/** Puntos por acertar el marcador exacto. Cualquier otro resultado da 0. */
export const EXACT_SCORE_POINTS = 10;

export interface Score {
  goalsLocal: number | null;
  goalsVisitor: number | null;
}

/** El partido tiene resultado cuando tiene los dos marcadores. */
export function isFinished(score: Score): boolean {
  return score.goalsLocal !== null && score.goalsVisitor !== null;
}

/** Puntos de un pronóstico para un partido terminado (sin pronóstico: 0). */
export function pointsFor(prediction: Score, result: Score): number {
  return isFinished(prediction) &&
    prediction.goalsLocal === result.goalsLocal &&
    prediction.goalsVisitor === result.goalsVisitor
    ? EXACT_SCORE_POINTS
    : 0;
}
