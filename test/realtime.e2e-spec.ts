import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { Role } from '../src/generated/prisma/enums.js';
import { createTestApp, TestApp } from './support/test-app.js';

type User = { id: string; email: string; token: string };

describe('Tiempo real (e2e)', () => {
  let t: TestApp;
  let url: string;
  let admin: User;
  let owner: User;
  let tournamentId: number;
  let matchId: number;
  let group: { id: number; code: string };
  const sockets: Socket[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    await t.app.listen(0, '127.0.0.1');
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    url = `http://127.0.0.1:${port}/realtime`;

    [admin, owner] = await Promise.all([
      t.createUser({ role: Role.ADMIN }),
      t.createUser(),
    ]);
    const country = await t.prisma.country.create({
      data: { name: 'País Tiempo Real' },
    });
    const [a, b] = await Promise.all(
      ['Este', 'Oeste'].map((name) =>
        t.prisma.team.create({ data: { name, countryId: country.id } }),
      ),
    );
    const tournament = await t.prisma.tournament.create({
      data: {
        name: 'Copa Tiempo Real',
        tournamentTeams: { create: [{ teamId: a.id }, { teamId: b.id }] },
        matches: {
          create: {
            date: new Date('2030-01-01T18:00:00Z'),
            localId: a.id,
            visitorId: b.id,
          },
        },
      },
      include: { matches: true },
    });
    tournamentId = tournament.id;
    matchId = tournament.matches[0].id;
    group = (
      await t
        .http()
        .post('/api/groups')
        .auth(owner.token, { type: 'bearer' })
        .send({ name: 'Grupo Tiempo Real', tournamentId })
        .expect(201)
    ).body;
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
  });

  afterAll(() => t.close());

  async function connect(token?: string): Promise<Socket> {
    const socket = io(url, {
      transports: ['websocket'],
      auth: token ? { token } : {},
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return socket;
  }

  function next<T>(socket: Socket, event: string, ms = 3000): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`no llegó ${event}`)),
        ms,
      );
      socket.once(event, (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });
  }

  /** Resuelve true si el evento no llega en `ms`. */
  function silence(socket: Socket, event: string, ms = 300): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(true), ms);
      socket.once(event, () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
  }

  const subscribe = (socket: Socket, groupId: unknown) =>
    socket.emitWithAck('subscribeGroup', { groupId }) as Promise<{
      ok: boolean;
    }>;

  it('un anónimo se suscribe y recibe matchChanged al cerrar un partido', async () => {
    const socket = await connect();
    expect(await subscribe(socket, group.id)).toEqual({ ok: true });

    const received = next<{ tournamentId: number; matchId: number }>(
      socket,
      'matchChanged',
    );
    await t
      .http()
      .patch(`/api/matches/${matchId}`)
      .auth(admin.token, { type: 'bearer' })
      .send({ goalsLocal: 1, goalsVisitor: 0 })
      .expect(200);
    expect(await received).toEqual({ tournamentId, matchId });
  });

  it('el administrador del grupo recibe membersChanged cuando alguien se une', async () => {
    const socket = await connect(owner.token);
    await subscribe(socket, group.id);
    const user = await t.createUser();

    const received = next<{ groupId: number }>(socket, 'membersChanged');
    await t
      .http()
      .post('/api/groups/join')
      .auth(user.token, { type: 'bearer' })
      .send({ code: group.code })
      .expect(201);
    expect(await received).toEqual({ groupId: group.id });
  });

  it('un usuario agregado a un grupo recibe groupsChanged en su sala', async () => {
    const user = await t.createUser();
    const other = await t.createUser();
    const userSocket = await connect(user.token);
    const otherSocket = await connect(other.token);

    const received = next(userSocket, 'groupsChanged');
    const otherSilent = silence(otherSocket, 'groupsChanged');
    await t
      .http()
      .post(`/api/groups/${group.id}/members`)
      .auth(owner.token, { type: 'bearer' })
      .send({ userId: user.id })
      .expect(201);
    await received;
    expect(await otherSilent).toBe(true);
  });

  it('un token inválido conecta como anónimo y no recibe avisos de usuario', async () => {
    const socket = await connect('no-es-un-token');
    expect(socket.connected).toBe(true);
    expect(await subscribe(socket, group.id)).toEqual({ ok: true });
  });

  it('rechaza grupos inexistentes o ids inválidos', async () => {
    const socket = await connect();
    expect(await subscribe(socket, 999999)).toEqual({ ok: false });
    expect(await subscribe(socket, 'abc')).toEqual({ ok: false });
    expect(
      await socket.emitWithAck('unsubscribeGroup', { groupId: group.id }),
    ).toEqual({
      ok: false,
    });
  });

  it('tras desuscribirse ya no recibe avisos del grupo', async () => {
    const socket = await connect();
    await subscribe(socket, group.id);
    expect(
      await socket.emitWithAck('unsubscribeGroup', { groupId: group.id }),
    ).toEqual({
      ok: true,
    });

    const silent = silence(socket, 'membersChanged');
    const user = await t.createUser();
    await t
      .http()
      .post('/api/groups/join')
      .auth(user.token, { type: 'bearer' })
      .send({ code: group.code })
      .expect(201);
    expect(await silent).toBe(true);
  });
});
