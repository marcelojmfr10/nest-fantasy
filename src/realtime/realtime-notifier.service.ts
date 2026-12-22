import { Injectable, Logger } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway.js';
import {
  GROUPS_CHANGED,
  groupRoom,
  MATCH_CHANGED,
  MEMBERS_CHANGED,
  tournamentRoom,
  userRoom,
} from './realtime-events.js';

/**
 * Se llama después de guardar con éxito. El cambio ya está guardado: si el aviso falla se
 * registra y la petición sigue siendo correcta.
 */
@Injectable()
export class RealtimeNotifier {
  private readonly logger = new Logger(RealtimeNotifier.name);

  constructor(private readonly gateway: RealtimeGateway) {}

  membersChanged(groupId: number): void {
    this.send(MEMBERS_CHANGED, () =>
      this.gateway.server
        .to(groupRoom(groupId))
        .emit(MEMBERS_CHANGED, { groupId }),
    );
  }

  matchChanged(tournamentId: number, matchId: number): void {
    this.send(MATCH_CHANGED, () =>
      this.gateway.server
        .to(tournamentRoom(tournamentId))
        .emit(MATCH_CHANGED, { tournamentId, matchId }),
    );
  }

  /** La lista de grupos de un usuario cambió (lo agregaron a uno). */
  groupsChanged(userId: string): void {
    this.send(GROUPS_CHANGED, () =>
      this.gateway.server.to(userRoom(userId)).emit(GROUPS_CHANGED),
    );
  }

  private send(event: string, emit: () => void): void {
    try {
      emit();
    } catch (error) {
      this.logger.warn(`Could not emit ${event}: ${String(error)}`);
    }
  }
}
