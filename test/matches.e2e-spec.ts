import { Role } from '../src/generated/prisma/enums.js';
import { createTestApp, TestApp } from './support/test-app.js';

describe('Partidos (e2e)', () => {
  let t: TestApp;
  let admin: { token: string };
  let users: { id: string; token: string }[];
  let tournamentId: number;
  let groupId: number;
  let teams: { a: number; b: number; c: number; d: number };

  beforeAll(async () => {
    t = await createTestApp();
    admin = await t.createUser({ role: Role.ADMIN });
    users = await Promise.all([t.createUser(), t.createUser(), t.createUser()]);

    const country = await t.prisma.country.create({
      data: { name: 'País Partidos' },
    });
    const [a, b, c, d] = await Promise.all(
      ['Alfa', 'Beta', 'Gamma', 'Delta'].map((name) =>
        t.prisma.team.create({ data: { name, countryId: country.id } }),
      ),
    );
    teams = { a: a.id, b: b.id, c: c.id, d: d.id };
    const tournament = await t.prisma.tournament.create({
      data: {
        name: 'Copa Partidos',
        tournamentTeams: {
          create: [{ teamId: a.id }, { teamId: b.id }, { teamId: c.id }],
        },
      },
    });
    tournamentId = tournament.id;
    const group = await t.prisma.group.create({
      data: {
        name: 'Grupo Partidos',
        code: 'PART01',
        adminId: users[0].id,
        tournamentId,
        members: {
          create: users.map((u) => ({ userId: u.id, isActive: true })),
        },
      },
    });
    groupId = group.id;
  });

  afterAll(() => t.close());

  const asAdmin = <
    R extends { auth: (token: string, o: { type: 'bearer' }) => R },
  >(
    req: R,
  ) => req.auth(admin.token, { type: 'bearer' });

  function createMatch(
    localId: number,
    visitorId: number,
    date = '2030-01-01T18:00:00Z',
  ) {
    return asAdmin(
      t.http().post(`/api/tournaments/${tournamentId}/matches`),
    ).send({
      date,
      localId,
      visitorId,
    });
  }

  it('un usuario normal puede leer partidos pero no escribirlos', async () => {
    const user = users[1];
    const match = (await createMatch(teams.a, teams.b).expect(201)).body;
    await t
      .http()
      .get(`/api/tournaments/${tournamentId}/matches`)
      .auth(user.token, { type: 'bearer' })
      .expect(200);
    await t
      .http()
      .post(`/api/tournaments/${tournamentId}/matches`)
      .auth(user.token, { type: 'bearer' })
      .send({
        date: '2030-01-01T18:00:00Z',
        localId: teams.a,
        visitorId: teams.b,
      })
      .expect(403);
    await t
      .http()
      .patch(`/api/matches/${match.id}`)
      .auth(user.token, { type: 'bearer' })
      .send({ goalsLocal: 1, goalsVisitor: 0 })
      .expect(403);
    await t
      .http()
      .delete(`/api/matches/${match.id}`)
      .auth(user.token, { type: 'bearer' })
      .expect(403);
  });

  it('valida que los equipos sean distintos y estén inscritos en el torneo', async () => {
    expect((await createMatch(teams.a, teams.a).expect(400)).body.code).toBe(
      'ERR011',
    );
    expect((await createMatch(teams.d, teams.a).expect(400)).body.code).toBe(
      'ERR010',
    );
    expect((await createMatch(teams.a, teams.d).expect(400)).body.code).toBe(
      'ERR011',
    );
    await asAdmin(t.http().post('/api/tournaments/999999/matches'))
      .send({
        date: '2030-01-01T18:00:00Z',
        localId: teams.a,
        visitorId: teams.b,
      })
      .expect(404);
  });

  it('al crear un partido genera los pronósticos vacíos de los miembros del grupo', async () => {
    const match = (await createMatch(teams.b, teams.c).expect(201)).body;
    const predictions = await t.prisma.prediction.findMany({
      where: { matchId: match.id },
    });
    expect(predictions).toHaveLength(users.length);
    expect(
      predictions.every((p) => p.groupId === groupId && p.goalsLocal === null),
    ).toBe(true);
  });

  it('un ADMIN cierra el partido y se asignan los puntos (10 al exacto, 0 al resto)', async () => {
    const match = (await createMatch(teams.a, teams.c).expect(201)).body;
    const predictionOf = (userId: string) =>
      t.prisma.prediction.findUniqueOrThrow({
        where: {
          groupId_matchId_userId: { groupId, matchId: match.id, userId },
        },
      });
    await t.prisma.prediction.update({
      where: { id: (await predictionOf(users[0].id)).id },
      data: { goalsLocal: 2, goalsVisitor: 1 },
    });
    await t.prisma.prediction.update({
      where: { id: (await predictionOf(users[1].id)).id },
      data: { goalsLocal: 1, goalsVisitor: 1 },
    });

    const closed = await asAdmin(t.http().patch(`/api/matches/${match.id}`))
      .send({ goalsLocal: 2, goalsVisitor: 1 })
      .expect(200);
    expect(closed.body).toMatchObject({
      isClosed: true,
      goalsLocal: 2,
      goalsVisitor: 1,
    });
    expect((await predictionOf(users[0].id)).points).toBe(10);
    expect((await predictionOf(users[1].id)).points).toBe(0);
    expect((await predictionOf(users[2].id)).points).toBe(0);

    // Corregir el resultado recalcula los puntos.
    await asAdmin(t.http().patch(`/api/matches/${match.id}`))
      .send({ goalsLocal: 1, goalsVisitor: 1 })
      .expect(200);
    expect((await predictionOf(users[0].id)).points).toBe(0);
    expect((await predictionOf(users[1].id)).points).toBe(10);

    // Reabrir quita los puntos.
    const reopened = await asAdmin(t.http().patch(`/api/matches/${match.id}`))
      .send({ goalsLocal: null, goalsVisitor: null })
      .expect(200);
    expect(reopened.body.isClosed).toBe(false);
    expect((await predictionOf(users[1].id)).points).toBeNull();
  });

  it('rechaza un solo marcador', async () => {
    const match = (await createMatch(teams.b, teams.a).expect(201)).body;
    await asAdmin(t.http().patch(`/api/matches/${match.id}`))
      .send({ goalsLocal: 1 })
      .expect(400);
  });

  it('lista primero los partidos abiertos y por fecha', async () => {
    const res = await asAdmin(
      t.http().get(`/api/tournaments/${tournamentId}/matches?limit=200`),
    ).expect(200);
    const rows = res.body.data as { isClosed: boolean; date: string }[];
    const sorted = [...rows].sort(
      (x, y) =>
        Number(x.isClosed) - Number(y.isClosed) || x.date.localeCompare(y.date),
    );
    expect(rows).toEqual(sorted);
    expect(rows[0]).toHaveProperty('local.name');
  });

  it('borra un partido con pronósticos vacíos, pero no uno ya pronosticado', async () => {
    const empty = (await createMatch(teams.c, teams.a).expect(201)).body;
    await asAdmin(t.http().delete(`/api/matches/${empty.id}`)).expect(204);
    expect(
      await t.prisma.prediction.count({ where: { matchId: empty.id } }),
    ).toBe(0);

    const used = (await createMatch(teams.c, teams.b).expect(201)).body;
    await t.prisma.prediction.updateMany({
      where: { matchId: used.id, userId: users[0].id },
      data: { goalsLocal: 0, goalsVisitor: 0 },
    });
    const res = await asAdmin(
      t.http().delete(`/api/matches/${used.id}`),
    ).expect(409);
    expect(res.body.code).toBe('ERR002');
    expect(
      await t.prisma.prediction.count({ where: { matchId: used.id } }),
    ).toBe(users.length);
  });
});
