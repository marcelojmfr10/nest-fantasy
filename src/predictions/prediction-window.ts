/** Los pronósticos se cierran este tiempo antes del inicio del partido. */
export const PREDICTION_CUTOFF_MS = 10 * 60 * 1000;

export interface MatchTiming {
  date: Date;
  goalsLocal: number | null;
  goalsVisitor: number | null;
}

/** Fecha límite para pronosticar un partido. */
export function predictionDeadline(match: Pick<MatchTiming, 'date'>): Date {
  return new Date(match.date.getTime() - PREDICTION_CUTOFF_MS);
}

/** Se puede pronosticar: sin resultado y faltan más de 10 minutos. */
export function isOpenForPredictions(match: MatchTiming, now: Date): boolean {
  return (
    match.goalsLocal === null &&
    match.goalsVisitor === null &&
    predictionDeadline(match) > now
  );
}

/**
 * Los pronósticos de los demás se ven cuando ya no se pueden cambiar: faltan 10 minutos
 * o menos, o el partido tiene resultado.
 */
export function arePredictionsVisible(match: MatchTiming, now: Date): boolean {
  return !isOpenForPredictions(match, now);
}
