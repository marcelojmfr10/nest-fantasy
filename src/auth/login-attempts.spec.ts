import {
  afterFailedAttempt,
  isLockedOut,
  LOCKOUT_MS,
} from './login-attempts.js';

describe('login-attempts', () => {
  const now = new Date('2026-01-01T12:00:00Z');

  it('no bloquea antes del tercer fallo', () => {
    expect(afterFailedAttempt(2, now)).toEqual({
      failedLoginCount: 2,
      lockoutEnd: null,
    });
  });

  it('bloquea 5 minutos al tercer fallo y reinicia el contador', () => {
    expect(afterFailedAttempt(3, now)).toEqual({
      failedLoginCount: 0,
      lockoutEnd: new Date(now.getTime() + LOCKOUT_MS),
    });
  });

  it('el bloqueo vence al pasar la fecha', () => {
    const end = new Date(now.getTime() + 1000);
    expect(isLockedOut(end, now)).toBe(true);
    expect(isLockedOut(end, new Date(now.getTime() + 1000))).toBe(false);
    expect(isLockedOut(null, now)).toBe(false);
  });
});
