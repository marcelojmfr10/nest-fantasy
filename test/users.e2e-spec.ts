import { Role } from '../src/generated/prisma/enums.js';
import { createTestApp, TestApp } from './support/test-app.js';

describe('Users (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  it('solo un ADMIN puede listar usuarios', async () => {
    const user = await t.createUser();
    const admin = await t.createUser({ role: Role.ADMIN });

    await t.http().get('/api/users').expect(401);
    await t
      .http()
      .get('/api/users')
      .auth(user.token, { type: 'bearer' })
      .expect(403);

    const res = await t
      .http()
      .get('/api/users')
      .query({ filter: user.email.toUpperCase(), limit: 5 })
      .auth(admin.token, { type: 'bearer' })
      .expect(200);
    expect(res.body.meta).toMatchObject({ total: 1, page: 1, limit: 5 });
    expect(res.body.data[0].email).toBe(user.email);
    expect(res.body.data[0]).not.toHaveProperty('passwordHash');
  });

  it('rechaza una página mayor a 200 registros', async () => {
    const admin = await t.createUser({ role: Role.ADMIN });
    await t
      .http()
      .get('/api/users?limit=201')
      .auth(admin.token, { type: 'bearer' })
      .expect(400);
  });

  it('actualiza su perfil y no deja cambiar el rol', async () => {
    const user = await t.createUser();
    const res = await t
      .http()
      .patch('/api/users/me')
      .auth(user.token, { type: 'bearer' })
      .send({ firstName: 'Nuevo', phone: null })
      .expect(200);
    expect(res.body).toMatchObject({
      firstName: 'Nuevo',
      phone: null,
      role: Role.USER,
    });

    await t
      .http()
      .patch('/api/users/me')
      .auth(user.token, { type: 'bearer' })
      .send({ role: Role.ADMIN })
      .expect(400);
  });

  it('un cambio de rol se aplica en la siguiente petición con el mismo token', async () => {
    const user = await t.createUser();
    await t
      .http()
      .get('/api/users')
      .auth(user.token, { type: 'bearer' })
      .expect(403);
    await t.prisma.user.update({
      where: { id: user.id },
      data: { role: Role.ADMIN },
    });
    await t
      .http()
      .get('/api/users')
      .auth(user.token, { type: 'bearer' })
      .expect(200);
  });
});
