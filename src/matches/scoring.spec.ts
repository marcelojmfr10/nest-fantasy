import { isFinished, pointsFor } from './scoring.js';

describe('scoring', () => {
  const result = { goalsLocal: 2, goalsVisitor: 1 };

  it('da 10 puntos al marcador exacto', () => {
    expect(pointsFor({ goalsLocal: 2, goalsVisitor: 1 }, result)).toBe(10);
  });

  it('da 0 al acertar solo el ganador o un marcador', () => {
    expect(pointsFor({ goalsLocal: 3, goalsVisitor: 1 }, result)).toBe(0);
    expect(pointsFor({ goalsLocal: 2, goalsVisitor: 0 }, result)).toBe(0);
  });

  it('da 0 a un pronóstico vacío', () => {
    expect(pointsFor({ goalsLocal: null, goalsVisitor: null }, result)).toBe(0);
  });

  it('un partido termina solo con los dos marcadores', () => {
    expect(isFinished({ goalsLocal: 0, goalsVisitor: 0 })).toBe(true);
    expect(isFinished({ goalsLocal: 1, goalsVisitor: null })).toBe(false);
  });
});
