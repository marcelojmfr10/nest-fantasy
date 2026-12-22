import {
  arePredictionsVisible,
  isOpenForPredictions,
} from './prediction-window.js';

describe('prediction-window', () => {
  const now = new Date('2030-01-01T12:00:00Z');
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
  const match = (minutes: number, goals: number | null = null) => ({
    date: at(minutes),
    goalsLocal: goals,
    goalsVisitor: goals,
  });

  it('está abierto si faltan más de 10 minutos y no hay resultado', () => {
    expect(isOpenForPredictions(match(11), now)).toBe(true);
  });

  it('se cierra a los 10 minutos exactos del inicio', () => {
    expect(isOpenForPredictions(match(10), now)).toBe(false);
    expect(isOpenForPredictions(match(-5), now)).toBe(false);
  });

  it('se cierra si el partido ya tiene resultado', () => {
    expect(isOpenForPredictions(match(60, 1), now)).toBe(false);
  });

  it('los pronósticos ajenos se ven justo cuando se cierran', () => {
    expect(arePredictionsVisible(match(11), now)).toBe(false);
    expect(arePredictionsVisible(match(10), now)).toBe(true);
  });
});
