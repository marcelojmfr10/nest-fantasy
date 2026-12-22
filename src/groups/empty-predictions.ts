import { Prisma } from '../generated/prisma/client.js';

/**
 * Crea los pronósticos vacíos de un miembro para todos los partidos del torneo del grupo.
 * Una consulta y una inserción; los existentes se saltan por el índice único.
 */
export async function createEmptyPredictions(
  tx: Prisma.TransactionClient,
  group: { id: number; tournamentId: number },
  userId: string,
): Promise<void> {
  const matches = await tx.match.findMany({
    where: { tournamentId: group.tournamentId },
    select: { id: true },
  });
  if (matches.length === 0) {
    return;
  }
  await tx.prediction.createMany({
    data: matches.map((match) => ({
      tournamentId: group.tournamentId,
      groupId: group.id,
      matchId: match.id,
      userId,
    })),
    skipDuplicates: true,
  });
}
