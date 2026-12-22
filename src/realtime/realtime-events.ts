/**
 * Contrato del canal en tiempo real. Los eventos solo llevan Ids: el cliente vuelve a pedir
 * los datos por REST.
 */
export const REALTIME_NAMESPACE = '/realtime';

/** Mensajes que envía el cliente (con ack `{ ok }`). */
export const SUBSCRIBE_GROUP = 'subscribeGroup';
export const UNSUBSCRIBE_GROUP = 'unsubscribeGroup';

/** Eventos que emite el servidor. */
export const MEMBERS_CHANGED = 'membersChanged';
export const MATCH_CHANGED = 'matchChanged';
export const GROUPS_CHANGED = 'groupsChanged';

export const groupRoom = (groupId: number) => `group-${groupId}`;
export const tournamentRoom = (tournamentId: number) =>
  `tournament-${tournamentId}`;
export const userRoom = (userId: string) => `user-${userId}`;
