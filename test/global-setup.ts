import { execSync } from 'node:child_process';

const TEST_DATABASE = 'fantasy_test';

/**
 * Recrea la base de pruebas antes de las e2e. Aborta si DATABASE_URL no apunta a
 * fantasy_test, para no borrar nunca otra base (por ejemplo, la de desarrollo).
 */
export default function setup(): void {
  const url = process.env.DATABASE_URL ?? '';
  const database = url ? new URL(url).pathname.replace(/^\//, '') : '';
  if (database !== TEST_DATABASE) {
    throw new Error(
      `Las pruebas e2e solo se ejecutan contra la base "${TEST_DATABASE}" (DATABASE_URL apunta a "${database}").`,
    );
  }

  const env = { ...process.env, DATABASE_URL: url };
  execSync('npx prisma migrate reset --force', { env, stdio: 'inherit' });
  execSync('npx prisma db seed', { env, stdio: 'inherit' });
}
