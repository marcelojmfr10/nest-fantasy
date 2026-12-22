import { Role } from '../src/generated/prisma/enums.js';
import {
  createTestApp,
  PASSWORD,
  TestApp,
  tokenFromMail,
} from './support/test-app.js';

describe('Auth (e2e)', () => {
  let t: TestApp;
  let countryId: number;

  beforeAll(async () => {
    t = await createTestApp();
    countryId = (await t.prisma.country.findFirstOrThrow()).id;
  });

  afterAll(() => t.close());

  beforeEach(() => t.mailbox.clear());

  function registration(email: string, extra: Record<string, unknown> = {}) {
    return {
      email,
      password: PASSWORD,
      firstName: 'Ana',
      lastName: 'Prueba',
      countryId,
      ...extra,
    };
  }

  describe('registro y rol', () => {
    it('un registro anónimo que pide ADMIN crea un USER', async () => {
      const res = await t
        .http()
        .post('/api/auth/register')
        .send(registration('anon-admin@test.local', { role: Role.ADMIN }))
        .expect(201);
      expect(res.body.role).toBe(Role.USER);
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('un registro sin rol crea un USER', async () => {
      const res = await t
        .http()
        .post('/api/auth/register')
        .send(registration('sin-rol@test.local'))
        .expect(201);
      expect(res.body.role).toBe(Role.USER);
    });

    it('un usuario normal no puede registrar un ADMIN', async () => {
      const user = await t.createUser();
      const res = await t
        .http()
        .post('/api/auth/register')
        .auth(user.token, { type: 'bearer' })
        .send(registration('por-user@test.local', { role: Role.ADMIN }))
        .expect(201);
      expect(res.body.role).toBe(Role.USER);
    });

    it('un ADMIN puede registrar otro ADMIN', async () => {
      const admin = await t.createUser({ role: Role.ADMIN });
      const res = await t
        .http()
        .post('/api/auth/register')
        .auth(admin.token, { type: 'bearer' })
        .send(registration('por-admin@test.local', { role: Role.ADMIN }))
        .expect(201);
      expect(res.body.role).toBe(Role.ADMIN);
    });

    it('rechaza un correo repetido con 409 ERR003', async () => {
      await t
        .http()
        .post('/api/auth/register')
        .send(registration('repetido@test.local'));
      const res = await t
        .http()
        .post('/api/auth/register')
        .send(registration('REPETIDO@test.local'))
        .expect(409);
      expect(res.body.code).toBe('ERR003');
    });

    it('rechaza un país inexistente con ERR004 y una contraseña débil con 400', async () => {
      const country = await t
        .http()
        .post('/api/auth/register')
        .send(registration('pais@test.local', { countryId: 999999 }))
        .expect(400);
      expect(country.body.code).toBe('ERR004');
      await t
        .http()
        .post('/api/auth/register')
        .send(registration('debil@test.local', { password: 'abcdefgh' }))
        .expect(400);
    });
  });

  describe('confirmación e inicio de sesión', () => {
    it('confirma con el enlace del correo, inicia sesión y lee su perfil', async () => {
      const email = 'flujo@test.local';
      await t
        .http()
        .post('/api/auth/register')
        .send(registration(email))
        .expect(201);

      const unconfirmed = await t
        .http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(403);
      expect(unconfirmed.body.code).toBe('ERR008');

      const token = tokenFromMail(t.mailbox, email);
      expect(t.mailbox.assertSent({ to: email }).link(/token=/).origin).toBe(
        'http://front.test',
      );
      await t
        .http()
        .post('/api/auth/confirm-email')
        .send({ token })
        .expect(204);
      const reused = await t
        .http()
        .post('/api/auth/confirm-email')
        .send({ token })
        .expect(400);
      expect(reused.body.code).toBe('ERR020');

      const login = await t
        .http()
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      expect(login.body.user.email).toBe(email);

      const me = await t
        .http()
        .get('/api/users/me')
        .auth(login.body.accessToken, { type: 'bearer' })
        .expect(200);
      expect(me.body.email).toBe(email);
      expect(me.body).not.toHaveProperty('passwordHash');
    });

    it('un correo desconocido y una contraseña mala responden igual', async () => {
      const user = await t.createUser();
      const unknown = await t
        .http()
        .post('/api/auth/login')
        .send({ email: 'nadie@test.local', password: PASSWORD })
        .expect(401);
      const wrong = await t
        .http()
        .post('/api/auth/login')
        .send({ email: user.email, password: 'Otra#2026xx' })
        .expect(401);
      expect(unknown.body).toEqual(wrong.body);
    });

    it('bloquea la cuenta al tercer fallo, incluso con la contraseña correcta después', async () => {
      const user = await t.createUser();
      const attempt = (password: string) =>
        t.http().post('/api/auth/login').send({ email: user.email, password });

      expect((await attempt('Mala#2026xx')).body.code).toBe('ERR006');
      expect((await attempt('Mala#2026xx')).body.code).toBe('ERR006');
      expect((await attempt('Mala#2026xx')).body.code).toBe('ERR007');
      expect((await attempt(PASSWORD)).body.code).toBe('ERR007');
    });

    it('sin token, las rutas privadas responden 401', async () => {
      await t.http().get('/api/users/me').expect(401);
    });
  });

  describe('recuperar y cambiar contraseña', () => {
    it('un correo desconocido responde 204 sin enviar nada', async () => {
      await t
        .http()
        .post('/api/auth/forgot-password')
        .send({ email: 'nadie@test.local' })
        .expect(204);
      t.mailbox.assertNotSent();
    });

    it('restablece con el enlace del correo y el token no se puede reutilizar', async () => {
      const user = await t.createUser();
      await t
        .http()
        .post('/api/auth/forgot-password')
        .send({ email: user.email, language: 'en' })
        .expect(204);
      expect(t.mailbox.assertSent({ to: user.email }).subject).toBe(
        'Fantasy - Password recovery',
      );

      const token = tokenFromMail(t.mailbox, user.email);
      const newPassword = 'Nueva#2026x';
      await t
        .http()
        .post('/api/auth/reset-password')
        .send({ token, newPassword })
        .expect(204);
      await t
        .http()
        .post('/api/auth/reset-password')
        .send({ token, newPassword: 'Otra#2026xx' })
        .expect(400);
      await t
        .http()
        .post('/api/auth/login')
        .send({ email: user.email, password: newPassword })
        .expect(200);
    });

    it('cambia la contraseña solo con la actual correcta', async () => {
      const user = await t.createUser();
      await t
        .http()
        .post('/api/users/me/password')
        .auth(user.token, { type: 'bearer' })
        .send({ currentPassword: 'Mala#2026xx', newPassword: 'Nueva#2026x' })
        .expect(400);
      await t
        .http()
        .post('/api/users/me/password')
        .auth(user.token, { type: 'bearer' })
        .send({ currentPassword: PASSWORD, newPassword: 'Nueva#2026x' })
        .expect(204);
    });
  });
});
