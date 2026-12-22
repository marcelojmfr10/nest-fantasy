import { Logger } from '@nestjs/common';
import { Public, WsAuthenticator } from '@nestjs/authentication';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { AuthUser } from '../auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  groupRoom,
  REALTIME_NAMESPACE,
  SUBSCRIBE_GROUP,
  tournamentRoom,
  UNSUBSCRIBE_GROUP,
  userRoom,
} from './realtime-events.js';

interface SocketData {
  /** groupId → tournamentId de las suscripciones de esta conexión. */
  groups?: Map<number, number>;
}

type Ack = { ok: boolean };

function toGroupId(payload: unknown): number | null {
  const value =
    typeof payload === 'object' && payload !== null
      ? (payload as { groupId?: unknown }).groupId
      : payload;
  return Number.isSafeInteger(value) && (value as number) > 0
    ? (value as number)
    : null;
}

/**
 * Admite anónimos (la vista pública de posiciones se actualiza) porque solo viajan Ids. Con
 * token en `handshake.auth.token`, la conexión entra además en la sala del usuario.
 */
@WebSocketGateway({ namespace: REALTIME_NAMESPACE })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Namespace;

  constructor(
    private readonly wsAuth: WsAuthenticator,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    // Nunca rechaza: un token inválido deja la conexión como anónima.
    const result = await this.wsAuth.authenticateConnection(client, undefined, {
      required: false,
    });
    const user = result?.user as AuthUser | undefined;
    if (user && client.connected) {
      await client.join(userRoom(user.id));
    }
  }

  @Public()
  @SubscribeMessage(SUBSCRIBE_GROUP)
  async subscribeGroup(
    @ConnectedSocket() client: Socket<never, never, never, SocketData>,
    @MessageBody() payload: unknown,
  ): Promise<Ack> {
    const groupId = toGroupId(payload);
    if (groupId === null) {
      return { ok: false };
    }
    try {
      const group = await this.prisma.group.findUnique({
        where: { id: groupId },
        select: { tournamentId: true },
      });
      if (!group) {
        return { ok: false };
      }
      await client.join([
        groupRoom(groupId),
        tournamentRoom(group.tournamentId),
      ]);
      client.data.groups ??= new Map();
      client.data.groups.set(groupId, group.tournamentId);
      return { ok: true };
    } catch (error) {
      this.logger.warn(`subscribeGroup ${groupId} failed: ${String(error)}`);
      return { ok: false };
    }
  }

  /** Sale del torneo solo si ningún otro grupo suscrito de esta conexión lo comparte. */
  @Public()
  @SubscribeMessage(UNSUBSCRIBE_GROUP)
  async unsubscribeGroup(
    @ConnectedSocket() client: Socket<never, never, never, SocketData>,
    @MessageBody() payload: unknown,
  ): Promise<Ack> {
    const groupId = toGroupId(payload);
    const groups = client.data.groups;
    const tournamentId = groupId === null ? undefined : groups?.get(groupId);
    if (groupId === null || !groups || tournamentId === undefined) {
      return { ok: false };
    }
    groups.delete(groupId);
    await client.leave(groupRoom(groupId));
    if (![...groups.values()].includes(tournamentId)) {
      await client.leave(tournamentRoom(tournamentId));
    }
    return { ok: true };
  }
}
