import { Role } from '../src/generated/prisma/enums.js';
import { PNG_1X1 } from './support/in-memory-image.storage.js';
import { createTestApp, TestApp } from './support/test-app.js';

describe('Catálogos (e2e)', () => {
  let t: TestApp;
  let admin: { token: string };
  let user: { token: string };
  let countryId: number;

  beforeAll(async () => {
    t = await createTestApp();
    admin = await t.createUser({ role: Role.ADMIN });
    user = await t.createUser();
    countryId = (
      await t.prisma.country.create({ data: { name: 'País Catálogo' } })
    ).id;
  });

  afterAll(() => t.close());

  const asAdmin = (req: ReturnType<ReturnType<TestApp['http']>['get']>) =>
    req.auth(admin.token, { type: 'bearer' });

  describe('permisos', () => {
    it('un usuario normal no puede escribir datos de administración', async () => {
      const writes = [
        t.http().post('/api/countries').send({ name: 'X' }),
        t.http().post('/api/teams').send({ name: 'X', countryId }),
        t.http().post('/api/tournaments').send({ name: 'X' }),
        t.http().post('/api/tournaments/1/teams').send({ teamId: 1 }),
        t.http().patch('/api/countries/1').send({ name: 'X' }),
        t.http().delete('/api/teams/1'),
        t.http().delete('/api/tournaments/1/teams/1'),
      ];
      for (const req of writes) {
        await req.auth(user.token, { type: 'bearer' }).expect(403);
      }
    });

    it('un usuario normal puede leer; un anónimo solo la lista corta de países', async () => {
      for (const path of ['/api/countries', '/api/teams', '/api/tournaments']) {
        await t
          .http()
          .get(path)
          .auth(user.token, { type: 'bearer' })
          .expect(200);
        await t.http().get(path).expect(401);
      }
      const res = await t.http().get('/api/countries/options').expect(200);
      expect(res.body.length).toBeGreaterThan(100);
    });
  });

  describe('países', () => {
    it('crea, filtra sin distinguir mayúsculas, renombra y no repite nombres', async () => {
      const created = await asAdmin(t.http().post('/api/countries'))
        .send({ name: '  Narnia ' })
        .expect(201);
      expect(created.body).toMatchObject({
        name: 'Narnia',
        _count: { teams: 0, users: 0 },
      });

      const list = await asAdmin(
        t.http().get('/api/countries?filter=NARN'),
      ).expect(200);
      expect(list.body.data.map((c: { name: string }) => c.name)).toEqual([
        'Narnia',
      ]);

      await asAdmin(t.http().patch(`/api/countries/${created.body.id}`))
        .send({ name: 'Narnia del Sur' })
        .expect(200);
      const duplicate = await asAdmin(t.http().post('/api/countries'))
        .send({ name: 'Narnia del Sur' })
        .expect(409);
      expect(duplicate.body.code).toBe('ERR003');
    });

    it('no borra un país con equipos (409 ERR002) y responde 404 si no existe', async () => {
      const country = await t.prisma.country.create({
        data: { name: 'Con equipos' },
      });
      await t.prisma.team.create({
        data: { name: 'Equipo', countryId: country.id },
      });
      const res = await asAdmin(
        t.http().delete(`/api/countries/${country.id}`),
      ).expect(409);
      expect(res.body.code).toBe('ERR002');
      const missing = await asAdmin(
        t.http().get('/api/countries/999999'),
      ).expect(404);
      expect(missing.body.code).toBe('ERR001');
    });
  });

  describe('equipos con imagen', () => {
    it('crea con imagen en multipart, la reemplaza y la borra al eliminar el equipo', async () => {
      const created = await asAdmin(t.http().post('/api/teams'))
        .field('name', 'Leones')
        .field('countryId', String(countryId))
        .field('isImageSquare', 'true')
        .attach('image', PNG_1X1, {
          filename: 'leones.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(created.body).toMatchObject({
        name: 'Leones',
        isImageSquare: true,
        countryId,
      });
      expect(created.body.imageUrl).toMatch(
        /^https:\/\/images\.test\/fantasy\/teams\//,
      );
      expect(t.images.images.size).toBe(1);
      const firstId = [...t.images.images.keys()][0];

      const updated = await asAdmin(
        t.http().patch(`/api/teams/${created.body.id}`),
      )
        .attach('image', PNG_1X1, {
          filename: 'otra.png',
          contentType: 'image/png',
        })
        .expect(200);
      expect(updated.body.imageUrl).not.toBe(created.body.imageUrl);
      expect(t.images.images.has(firstId)).toBe(false);
      expect(t.images.images.size).toBe(1);

      await asAdmin(t.http().delete(`/api/teams/${created.body.id}`)).expect(
        204,
      );
      expect(t.images.images.size).toBe(0);
    });

    it('si el equipo ya existe, no deja la imagen subida huérfana', async () => {
      await asAdmin(t.http().post('/api/teams'))
        .send({ name: 'Tigres', countryId })
        .expect(201);
      const res = await asAdmin(t.http().post('/api/teams'))
        .field('name', 'Tigres')
        .field('countryId', String(countryId))
        .attach('image', PNG_1X1, {
          filename: 'tigres.png',
          contentType: 'image/png',
        })
        .expect(409);
      expect(res.body.code).toBe('ERR003');
      expect(t.images.images.size).toBe(0);
    });

    it('rechaza un archivo que no es imagen y un país inexistente', async () => {
      await asAdmin(t.http().post('/api/teams'))
        .field('name', 'Falso')
        .field('countryId', String(countryId))
        .attach('image', Buffer.from('no soy una imagen'), {
          filename: 'falso.png',
          contentType: 'image/png',
        })
        .expect(400);
      const res = await asAdmin(t.http().post('/api/teams'))
        .send({ name: 'Sin país', countryId: 999999 })
        .expect(400);
      expect(res.body.code).toBe('ERR004');
    });

    it('rechaza una imagen de más de 2 MB', async () => {
      const big = Buffer.concat([PNG_1X1, Buffer.alloc(2 * 1024 * 1024)]);
      const res = await asAdmin(t.http().post('/api/teams'))
        .field('name', 'Grande')
        .field('countryId', String(countryId))
        .attach('image', big, {
          filename: 'grande.png',
          contentType: 'image/png',
        });
      expect([400, 413]).toContain(res.status);
      expect(t.images.images.size).toBe(0);
    });
  });

  describe('torneos y sus equipos', () => {
    it('crea un torneo, le agrega equipos y no repite ni acepta equipos inexistentes', async () => {
      const tournament = await asAdmin(t.http().post('/api/tournaments'))
        .send({ name: 'Copa Catálogo', remarks: '' })
        .expect(201);
      expect(tournament.body).toMatchObject({ isActive: true, remarks: null });
      const id = tournament.body.id;

      const team = await t.prisma.team.create({
        data: { name: 'Pumas', countryId },
      });
      await asAdmin(t.http().post(`/api/tournaments/${id}/teams`))
        .send({ teamId: team.id })
        .expect(201);
      const again = await asAdmin(t.http().post(`/api/tournaments/${id}/teams`))
        .send({ teamId: team.id })
        .expect(409);
      expect(again.body.code).toBe('ERR003');
      const missing = await asAdmin(
        t.http().post(`/api/tournaments/${id}/teams`),
      )
        .send({ teamId: 999999 })
        .expect(400);
      expect(missing.body.code).toBe('ERR005');

      const options = await t
        .http()
        .get(`/api/tournaments/${id}/teams/options`)
        .auth(user.token, { type: 'bearer' })
        .expect(200);
      expect(options.body).toEqual([
        expect.objectContaining({ id: team.id, name: 'Pumas' }),
      ]);

      const detail = await asAdmin(
        t.http().get(`/api/tournaments/${id}`),
      ).expect(200);
      expect(detail.body._count.tournamentTeams).toBe(1);

      await asAdmin(
        t.http().delete(`/api/tournaments/${id}/teams/${team.id}`),
      ).expect(204);
      await asAdmin(
        t.http().delete(`/api/tournaments/${id}/teams/${team.id}`),
      ).expect(404);
    });

    it('la lista corta de torneos solo trae los activos', async () => {
      await asAdmin(t.http().post('/api/tournaments'))
        .field('name', 'Copa Inactiva')
        .field('isActive', 'false')
        .expect(201);
      const res = await asAdmin(
        t.http().get('/api/tournaments/options'),
      ).expect(200);
      expect(res.body.map((x: { name: string }) => x.name)).not.toContain(
        'Copa Inactiva',
      );
    });
  });
});
