import { Role } from '../src/generated/prisma/enums.js';
import { PNG_1X1 } from './support/in-memory-image.storage.js';
import { createTestApp, TestApp } from './support/test-app.js';

type User = { id: string; email: string; token: string };

describe('Grupos y miembros (e2e)', () => {
  let t: TestApp;
  let appAdmin: User;
  let tournamentId: number;
  let matchIds: number[];

  beforeAll(async () => {
    t = await createTestApp();
    appAdmin = await t.createUser({ role: Role.ADMIN });
    const country = await t.prisma.country.create({
      data: { name: 'País Grupos' },
    });
    const [a, b] = await Promise.all(
      ['Uno', 'Dos'].map((name) =>
        t.prisma.team.create({ data: { name, countryId: country.id } }),
      ),
    );
    const tournament = await t.prisma.tournament.create({
      data: {
        name: 'Copa Grupos',
        tournamentTeams: { create: [{ teamId: a.id }, { teamId: b.id }] },
        matches: {
          create: [
            {
              date: new Date('2030-01-01T18:00:00Z'),
              localId: a.id,
              visitorId: b.id,
            },
            {
              date: new Date('2030-01-02T18:00:00Z'),
              localId: b.id,
              visitorId: a.id,
            },
          ],
        },
      },
      include: { matches: true },
    });
    tournamentId = tournament.id;
    matchIds = tournament.matches.map((m) => m.id);
  });

  afterAll(() => t.close());

  async function createGroup(owner: User, name: string) {
    const res = await t
      .http()
      .post('/api/groups')
      .auth(owner.token, { type: 'bearer' })
      .send({ name, tournamentId })
      .expect(201);
    return res.body as { id: number; code: string; adminId: string };
  }

  function join(user: User, code: string) {
    return t
      .http()
      .post('/api/groups/join')
      .auth(user.token, { type: 'bearer' })
      .send({ code });
  }

  describe('crear y ver', () => {
    it('el creador queda como administrador y miembro activo, con sus pronósticos', async () => {
      const owner = await t.createUser();
      const group = await createGroup(owner, 'Grupo Creador');
      expect(group.adminId).toBe(owner.id);
      expect(group.code).toMatch(/^[A-Z0-9]{6}$/);

      const me = await t
        .http()
        .get(`/api/groups/${group.id}/members/me`)
        .auth(owner.token, { type: 'bearer' })
        .expect(200);
      expect(me.body.isActive).toBe(true);
      expect(
        await t.prisma.prediction.count({
          where: { groupId: group.id, userId: owner.id },
        }),
      ).toBe(matchIds.length);
    });

    it('no crea grupos de un torneo inactivo o inexistente (ERR009)', async () => {
      const owner = await t.createUser();
      const inactive = await t.prisma.tournament.create({
        data: { name: 'Copa Cerrada', isActive: false },
      });
      for (const id of [inactive.id, 999999]) {
        const res = await t
          .http()
          .post('/api/groups')
          .auth(owner.token, { type: 'bearer' })
          .send({ name: 'X', tournamentId: id })
          .expect(400);
        expect(res.body.code).toBe('ERR009');
      }
    });

    it('acepta una imagen en multipart', async () => {
      const owner = await t.createUser();
      const res = await t
        .http()
        .post('/api/groups')
        .auth(owner.token, { type: 'bearer' })
        .field('name', 'Grupo con imagen')
        .field('tournamentId', String(tournamentId))
        .attach('image', PNG_1X1, {
          filename: 'g.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(res.body.imageUrl).toMatch(/fantasy\/groups\//);
    });

    it('las vistas públicas no muestran el código; "mis grupos" sí', async () => {
      const owner = await t.createUser();
      const group = await createGroup(owner, 'Grupo Público');

      const one = await t.http().get(`/api/groups/${group.id}`).expect(200);
      expect(one.body).not.toHaveProperty('code');
      expect(one.body._count.members).toBe(1);

      const list = await t
        .http()
        .get('/api/groups/public?filter=grupo público')
        .expect(200);
      expect(list.body.data[0]).not.toHaveProperty('code');

      const mine = await t
        .http()
        .get('/api/groups')
        .auth(owner.token, { type: 'bearer' });
      expect(mine.body.data).toEqual([
        expect.objectContaining({ id: group.id, code: group.code }),
      ]);
    });
  });

  describe('unirse por código', () => {
    it('queda inactivo hasta que lo activen, con sus pronósticos, y no se une dos veces', async () => {
      const owner = await t.createUser();
      const user = await t.createUser();
      const group = await createGroup(owner, 'Grupo Unirse');

      const res = await join(user, group.code.toLowerCase()).expect(201);
      expect(res.body).toMatchObject({ groupId: group.id, isActive: false });
      expect(res.body.user).not.toHaveProperty('email');
      expect(
        await t.prisma.prediction.count({
          where: { groupId: group.id, userId: user.id },
        }),
      ).toBe(matchIds.length);

      expect((await join(user, group.code).expect(409)).body.code).toBe(
        'ERR003',
      );
    });

    it('rechaza un código inexistente o de un grupo inactivo (ERR017)', async () => {
      const owner = await t.createUser();
      const user = await t.createUser();
      const group = await createGroup(owner, 'Grupo Inactivo');
      await t.prisma.group.update({
        where: { id: group.id },
        data: { isActive: false },
      });

      expect((await join(user, 'ZZZZZZ').expect(400)).body.code).toBe('ERR017');
      expect((await join(user, group.code).expect(400)).body.code).toBe(
        'ERR017',
      );
    });
  });

  describe('permisos', () => {
    it('un miembro no puede activarse a sí mismo', async () => {
      const owner = await t.createUser();
      const user = await t.createUser();
      const group = await createGroup(owner, 'Grupo Autoactivar');
      const member = (await join(user, group.code).expect(201)).body;

      await t
        .http()
        .patch(`/api/groups/${group.id}/members/${member.id}`)
        .auth(user.token, { type: 'bearer' })
        .send({ isActive: true })
        .expect(403);
    });

    it('un usuario no puede agregar miembros al grupo de otro', async () => {
      const owner = await t.createUser();
      const intruder = await t.createUser();
      const victim = await t.createUser();
      const group = await createGroup(owner, 'Grupo Ajeno Miembros');

      await t
        .http()
        .post(`/api/groups/${group.id}/members`)
        .auth(intruder.token, { type: 'bearer' })
        .send({ userId: victim.id })
        .expect(403);
    });

    it('el administrador del grupo y un ADMIN pueden gestionar miembros', async () => {
      const owner = await t.createUser();
      const [first, second] = await Promise.all([
        t.createUser(),
        t.createUser(),
      ]);
      const group = await createGroup(owner, 'Grupo Gestión');

      const added = await t
        .http()
        .post(`/api/groups/${group.id}/members`)
        .auth(owner.token, { type: 'bearer' })
        .send({ userId: first.id })
        .expect(201);
      expect(added.body.isActive).toBe(true);

      const joined = (await join(second, group.code).expect(201)).body;
      await t
        .http()
        .patch(`/api/groups/${group.id}/members/${joined.id}`)
        .auth(appAdmin.token, { type: 'bearer' })
        .send({ isActive: true })
        .expect(200);
      await t
        .http()
        .patch(`/api/groups/${group.id}/members/${added.body.id}`)
        .auth(owner.token, { type: 'bearer' })
        .send({ isActive: false })
        .expect(200);

      const bad = await t
        .http()
        .post(`/api/groups/${group.id}/members`)
        .auth(owner.token, { type: 'bearer' })
        .send({ userId: '00000000-0000-4000-8000-000000000000' })
        .expect(400);
      expect(bad.body.code).toBe('ERR013');
    });

    it('un miembro de otro grupo no se puede modificar desde este (404 ERR015)', async () => {
      const owner = await t.createUser();
      const other = await t.createUser();
      const mine = await createGroup(owner, 'Grupo Mío');
      const theirs = await createGroup(other, 'Grupo Suyo');
      const theirMember = await t.prisma.userGroup.findFirstOrThrow({
        where: { groupId: theirs.id },
      });

      const res = await t
        .http()
        .patch(`/api/groups/${mine.id}/members/${theirMember.id}`)
        .auth(owner.token, { type: 'bearer' })
        .send({ isActive: false })
        .expect(404);
      expect(res.body.code).toBe('ERR015');
    });

    it('un usuario no puede editar ni borrar el grupo de otro', async () => {
      const owner = await t.createUser();
      const intruder = await t.createUser();
      const group = await createGroup(owner, 'Grupo Protegido');

      await t
        .http()
        .patch(`/api/groups/${group.id}`)
        .auth(intruder.token, { type: 'bearer' })
        .send({ name: 'Hackeado' })
        .expect(403);
      await t
        .http()
        .delete(`/api/groups/${group.id}`)
        .auth(intruder.token, { type: 'bearer' })
        .expect(403);
      await t
        .http()
        .patch('/api/groups/999999')
        .auth(intruder.token, { type: 'bearer' })
        .send({})
        .expect(404);
    });

    it('el administrador del grupo puede editarlo', async () => {
      const owner = await t.createUser();
      const group = await createGroup(owner, 'Grupo Editable');
      const res = await t
        .http()
        .patch(`/api/groups/${group.id}`)
        .auth(owner.token, { type: 'bearer' })
        .send({
          name: 'Grupo Editado',
          remarks: 'Premio 70/30',
          isActive: false,
        })
        .expect(200);
      expect(res.body).toMatchObject({
        name: 'Grupo Editado',
        remarks: 'Premio 70/30',
        isActive: false,
      });
    });
  });

  describe('borrar', () => {
    it('borra un grupo sin pronósticos con marcador, con sus miembros', async () => {
      const owner = await t.createUser();
      const user = await t.createUser();
      const group = await createGroup(owner, 'Grupo Borrable');
      await join(user, group.code).expect(201);

      await t
        .http()
        .delete(`/api/groups/${group.id}`)
        .auth(owner.token, { type: 'bearer' })
        .expect(204);
      expect(
        await t.prisma.userGroup.count({ where: { groupId: group.id } }),
      ).toBe(0);
      expect(
        await t.prisma.prediction.count({ where: { groupId: group.id } }),
      ).toBe(0);
    });

    it('no borra un grupo con pronósticos con marcador (409 ERR002) y no toca nada', async () => {
      const owner = await t.createUser();
      const group = await createGroup(owner, 'Grupo Con Pronósticos');
      await t.prisma.prediction.updateMany({
        where: { groupId: group.id, matchId: matchIds[0] },
        data: { goalsLocal: 1, goalsVisitor: 0 },
      });

      const res = await t
        .http()
        .delete(`/api/groups/${group.id}`)
        .auth(owner.token, { type: 'bearer' })
        .expect(409);
      expect(res.body.code).toBe('ERR002');
      expect(
        await t.prisma.userGroup.count({ where: { groupId: group.id } }),
      ).toBe(1);
      expect(
        await t.prisma.prediction.count({ where: { groupId: group.id } }),
      ).toBe(matchIds.length);
    });
  });
});
