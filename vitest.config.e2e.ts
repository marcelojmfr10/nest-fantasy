import { defineConfig } from 'vitest/config';

// Las e2e usan siempre la base fantasy_test (test/global-setup.ts aborta si no).
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5434/fantasy_test?schema=public';

// globalSetup no recibe test.env: se fija en el proceso para que todo use la misma base.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = testDatabaseUrl;

// Valores fijos de prueba: no dependen del .env local.
const testEnv = {
  JWT_SECRET: 'e2e-test-secret-at-least-32-bytes-long!!',
  JWT_EXPIRES_IN: '15m',
  FRONTEND_URL: 'http://front.test',
  MAIL_PROVIDER: 'smtp',
  MAIL_FROM: 'Fantasy <no-reply@fantasy.test>',
  AUTH_THROTTLE_LIMIT: '10000',
};
Object.assign(process.env, testEnv);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Comparten la base de datos: un archivo a la vez.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      ...testEnv,
    },
  },
});
