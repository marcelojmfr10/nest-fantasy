# Fantasy API

API REST de pronósticos de fútbol por grupos. Reescritura en NestJS del backend .NET de Fantasy.

## Stack

- NestJS 12 (ESM), TypeScript 6
- Prisma 7.5 con PostgreSQL 16 (adaptador `@prisma/adapter-pg`)
- Vitest + Supertest, oxlint, Prettier
- Docker Compose: PostgreSQL y Mailpit

## Puesta en marcha

Requisitos: Node 20.11 o superior y Docker.

```bash
npm install                 # también genera el cliente Prisma
cp .env.template .env       # completar valores
docker compose up -d        # Postgres en 5434 y Mailpit en 1025/8025
npx prisma migrate dev      # aplica las migraciones
npx prisma db seed          # países iniciales (idempotente)
npm run start:dev
```

- API: `http://localhost:3000/api`
- Documentación OpenAPI (fuera de producción): `http://localhost:3000/docs`
- Salud: `GET /api/health`

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run build` | Compila a `dist/` |
| `npm run start:dev` | Arranca en modo watch |
| `npm run lint` | oxlint con tipos |
| `npm run format` | Prettier |
| `npm test` | Pruebas unitarias (`*.spec.ts`) |
| `npm run test:e2e` | Pruebas e2e (`test/*.e2e-spec.ts`) |
| `npm run prisma:migrate` | `prisma migrate dev` |
| `npx prisma db seed` | Siembra los países (no crea usuarios) |

## Variables de entorno

Ver `.env.template`. La app valida las variables al arrancar y se detiene si falta alguna.

| Variable | Uso |
|---|---|
| `NODE_ENV` | `development`, `test` o `production` |
| `PORT` | Puerto HTTP (3000) |
| `DATABASE_URL` | Cadena de conexión de Postgres |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma. Vacío permite cualquiera (solo desarrollo) |

## Convenciones de la API

- Prefijo `/api`.
- Listas paginadas con `?page=1&limit=10&filter=texto` (máximo 200 por página). Respuesta: `{ data, meta: { total, page, limit, pages } }`.
- Errores: `{ statusCode, code?, message }`. `code` es un código de dominio `ERRxxx` (ver `src/common/errors/error-code.ts`).

## Pruebas e2e

Se ejecutan contra la base `fantasy_test` del contenedor (la crea `docker/init/01-test-db.sql`). Antes de cada ejecución, `test/global-setup.ts` la recrea con `prisma migrate reset --force` y siembra los países. **Aborta si `DATABASE_URL` no apunta a `fantasy_test`**, para no borrar otra base. Otra URL de pruebas: variable `TEST_DATABASE_URL`.
