import { Role } from '../src/generated/prisma/enums.js';
import { createTestApp, TestApp } from './support/test-app.js';

type User = { id: string; email: string; token: string };

describe('Pronósticos (e2e)', () => {
  let t: TestApp;
  let appAdmin: User;
  let owner: User;
  let active: User;
  let inactive: User;
  let outsider: User;
  let groupId: number;
  let match: { future: number; soon: number; past: number };

  const minutes = (n: number) => new Date(Date.now() + n * 60_000);

  beforeAll(async () => {
    t = await createTestApp();
    [appAdmin, owner, active, inactive, outsider] = await Promise.all([
      t.createUser({ role: Role.ADMIN }),
      t.createUser(),
      t.createUser(),
      t.createUser(),
      t.createUser(),
    ]);
    const country = await t.prisma.country.create({
      data: { name: 'País Pronósticos' },
    });
    const [a, b] = await Promise.all(
      ['Norte', 'Sur'].map((name) =>
        t.prisma.team.create({ data: { name, countryId: country.id } }),
      ),
    );
    const tournament = await t.prisma.tournament.create({
      data: {
        name: 'Copa Pronósticos',
        tournamentTeams: { create: [{ teamId: a.id }, { teamId: b.id }] },
      },
    });
    const create = (date: Date) =>
      t.prisma.match.create({
        data: {
          tournamentId: tournament.id,
          date,
          localId: a.id,
          visitorId: b.id,
        },
      });
    const [future, soon, past] = await Promise.all([
      create(minutes(2 * 24 * 60)),
      create(minutes(5)),
      create(minutes(-120)),
    ]);
    match = { future: future.id, soon: soon.id, past: past.id };

    const group = await t
      .http()
      .post('/api/groups')
      .auth(owner.token, { type: 'bearer' })
      .send({ name: 'Grupo Pronósticos', tournamentId: tournament.id })
      .expect(201);
    groupId = group.body.id;
    for (const user of [active, inactive]) {
      await t
        .http()
        .post('/api/groups/join')
        .auth(user.token, { type: 'bearer' })
        .send({ code: group.body.code })
        .expect(201);
    }
    await t.prisma.userGroup.updateMany({
      where: { groupId, userId: active.id },
      data: { isActive: true },
    });
  });

  afterAll(() => t.close());

  const predictionId = async (userId: string, matchId: number) =>
    (
      await t.prisma.prediction.findUniqueOrThrow({
        where: { groupId_matchId_userId: { groupId, matchId, userId } },
      })
    ).id;

  const edit = (
    user: User,
    id: number,
    goalsLocal: number | null,
    goalsVisitor: number | null,
  ) =>
    t
      .http()
      .patch(`/api/predictions/${id}`)
      .auth(user.token, { type: 'bearer' })
      .send({ goalsLocal, goalsVisitor });

  describe('editar', () => {
    it('el dueño edita su pronóstico', async () => {
      const id = await predictionId(owner.id, match.future);
      const res = await edit(owner, id, 2, 1).expect(200);
      expect(res.body).toMatchObject({
        goalsLocal: 2,
        goalsVisitor: 1,
        isOpen: true,
      });
    });

    it('un usuario no puede editar el pronóstico de otro (404 ERR016)', async () => {
      const id = await predictionId(owner.id, match.future);
      const res = await edit(active, id, 0, 0).expect(404);
      expect(res.body.code).toBe('ERR016');
      expect(
        (await t.prisma.prediction.findUniqueOrThrow({ where: { id } }))
          .goalsLocal,
      ).toBe(2);
    });

    it('no se edita a 10 minutos o menos del partido, ni con resultado (ERR018)', async () => {
      const soon = await edit(
        owner,
        await predictionId(owner.id, match.soon),
        1,
        0,
      ).expect(400);
      expect(soon.body.code).toBe('ERR018');
      const past = await edit(
        owner,
        await predictionId(owner.id, match.past),
        1,
        0,
      ).expect(400);
      expect(past.body.code).toBe('ERR018');
    });

    it('un miembro inactivo no puede editar sus pronósticos (ERR019)', async () => {
      const res = await edit(
        inactive,
        await predictionId(inactive.id, match.future),
        1,
        1,
      ).expect(403);
      expect(res.body.code).toBe('ERR019');
    });

    it('rechaza un solo marcador y permite borrar con los dos en null', async () => {
      const id = await predictionId(active.id, match.future);
      await edit(active, id, 1, null).expect(400);
      await edit(active, id, 3, 3).expect(200);
      const cleared = await edit(active, id, null, null).expect(200);
      expect(cleared.body).toMatchObject({
        goalsLocal: null,
        goalsVisitor: null,
      });
    });

    it('no hay otras escrituras de pronósticos para un usuario normal', async () => {
      await t
        .http()
        .post('/api/predictions')
        .auth(active.token, { type: 'bearer' })
        .send({
          groupId,
          matchId: match.future,
          userId: owner.id,
          goalsLocal: 9,
          goalsVisitor: 9,
        })
        .expect(404);
      await t
        .http()
        .delete(
          `/api/predictions/${await predictionId(owner.id, match.future)}`,
        )
        .auth(active.token, { type: 'bearer' })
        .expect(404);
    });
  });

  describe('listar', () => {
    it('mis pronósticos: abiertos primero, con isOpen y los equipos', async () => {
      const res = await t
        .http()
        .get(`/api/groups/${groupId}/predictions/me`)
        .auth(owner.token, { type: 'bearer' })
        .expect(200);
      expect(res.body.meta.total).toBe(3);
      const byMatch = Object.fromEntries(
        res.body.data.map((p: { matchId: number; isOpen: boolean }) => [
          p.matchId,
          p.isOpen,
        ]),
      );
      expect(byMatch).toEqual({
        [match.future]: true,
        [match.soon]: false,
        [match.past]: false,
      });
      expect(res.body.data[0].match).toHaveProperty('local.name', 'Norte');
    });

    it('los pronósticos de otros se ven solo cuando se cierran, y solo para miembros', async () => {
      const path = (matchId: number) =>
        `/api/groups/${groupId}/matches/${matchId}/predictions`;

      const hidden = await t
        .http()
        .get(path(match.future))
        .auth(active.token, { type: 'bearer' })
        .expect(403);
      expect(hidden.body.code).toBe('ERR021');

      const visible = await t
        .http()
        .get(path(match.soon))
        .auth(inactive.token, { type: 'bearer' })
        .expect(200);
      expect(visible.body.meta.total).toBe(3);
      expect(visible.body.data[0].user).not.toHaveProperty('email');

      const notMember = await t
        .http()
        .get(path(match.soon))
        .auth(outsider.token, { type: 'bearer' })
        .expect(403);
      expect(notMember.body.code).toBe('ERR022');
      await t
        .http()
        .get(path(match.soon))
        .auth(appAdmin.token, { type: 'bearer' })
        .expect(200);
    });
  });

  describe('posiciones y balance', () => {
    beforeAll(async () => {
      // Pronósticos del partido ya jugado (cargados antes de su cierre) y cierre por la API.
      await t.prisma.prediction.update({
        where: { id: await predictionId(owner.id, match.past) },
        data: { goalsLocal: 1, goalsVisitor: 0 },
      });
      await t.prisma.prediction.update({
        where: { id: await predictionId(active.id, match.past) },
        data: { goalsLocal: 1, goalsVisitor: 0 },
      });
      await t
        .http()
        .patch(`/api/matches/${match.past}`)
        .auth(appAdmin.token, { type: 'bearer' })
        .send({ goalsLocal: 1, goalsVisitor: 0 })
        .expect(200);
    });

    it('la tabla es pública, ordena por puntos y comparte posición en empates', async () => {
      const res = await t
        .http()
        .get(`/api/groups/${groupId}/positions`)
        .expect(200);
      expect(res.body.meta.total).toBe(3);
      const rows = res.body.data as {
        position: number;
        points: number;
        user: { id: string };
      }[];
      expect(rows.map((r) => [r.position, r.points])).toEqual([
        [1, 10],
        [1, 10],
        [3, 0],
      ]);
      expect(rows[2].user.id).toBe(inactive.id);
      expect(rows[0].user).not.toHaveProperty('email');
    });

    it('filtrar por nombre no cambia la posición', async () => {
      await t.prisma.user.update({
        where: { id: inactive.id },
        data: { lastName: 'Zúñiga' },
      });
      const res = await t
        .http()
        .get(`/api/groups/${groupId}/positions`)
        .query({ filter: 'ZÚÑIGA' })
        .expect(200);
      expect(res.body.data).toEqual([
        expect.objectContaining({ position: 3, points: 0 }),
      ]);
      expect(res.body.meta.total).toBe(1);
    });

    it('el balance trae solo partidos con resultado y el total de puntos', async () => {
      const res = await t
        .http()
        .get(`/api/groups/${groupId}/predictions/me/balance`)
        .auth(owner.token, { type: 'bearer' })
        .expect(200);
      expect(res.body.meta.total).toBe(1);
      expect(res.body.data[0]).toMatchObject({
        matchId: match.past,
        points: 10,
      });
      expect(res.body.totalPoints).toBe(10);
    });

    it('un grupo inexistente responde 404', async () => {
      await t.http().get('/api/groups/999999/positions').expect(404);
    });
  });
});
