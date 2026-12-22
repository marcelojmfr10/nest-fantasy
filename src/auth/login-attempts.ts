/** Intentos fallidos seguidos antes de bloquear la cuenta. */
export const MAX_FAILED_ATTEMPTS = 3;
/** Duración del bloqueo. */
export const LOCKOUT_MS = 5 * 60 * 1000;

export function isLockedOut(lockoutEnd: Date | null, now: Date): boolean {
  return lockoutEnd !== null && lockoutEnd > now;
}

/**
 * Resultado de registrar un intento fallido: si bloquea, el contador vuelve a 0 y la
 * cuenta queda bloqueada hasta `lockoutEnd`.
 */
export function afterFailedAttempt(
  failedCount: number,
  now: Date,
): { failedLoginCount: number; lockoutEnd: Date | null } {
  if (failedCount >= MAX_FAILED_ATTEMPTS) {
    return {
      failedLoginCount: 0,
      lockoutEnd: new Date(now.getTime() + LOCKOUT_MS),
    };
  }
  return { failedLoginCount: failedCount, lockoutEnd: null };
}
