# AGENTS.md

Guía para agentes de código. La documentación para personas está en `README.md`.

## Proyecto

API REST de pronósticos de fútbol por grupos, migrada desde el backend .NET de Fantasy (`C:\csharp\fantasy`, no modificar ese repositorio). NestJS 12, Prisma 7.5 (fijado en `7.5.0`), PostgreSQL 16.

## Comandos

```bash
docker compose up -d      # Postgres (5434) y Mailpit (SMTP 1025, web 8025)
npm run build
npm run lint
npm test                  # unitarias
npm run test:e2e          # e2e
npx prisma migrate dev --name <nombre>
```

Antes de dar algo por terminado: `npm run build`, `npm run lint`, `npm test` y `npm run test:e2e`.

## Dónde está cada cosa

| Necesito... | Archivo |
|---|---|
| Arranque, CORS, Swagger | `src/main.ts` |
| Prefijo, `ValidationPipe`, filtro global (compartido con e2e) | `src/setup-app.ts` |
| Validación de variables de entorno | `src/config/env.validation.ts` |
| Cliente Prisma | `src/prisma/prisma.service.ts` (generado en `src/generated/prisma`, no versionado) |
| Esquema y migraciones | `prisma/schema.prisma`, `prisma/migrations` |
| Paginación | `src/common/pagination.ts`, `src/common/dto/pagination-query.dto.ts` |
| Seed (solo países) | `prisma/seed.ts`, `prisma/data/countries.ts` |
| Preparación de e2e (recrea `fantasy_test`) | `test/global-setup.ts`, `vitest.config.e2e.ts` |
| Errores de dominio | `src/common/errors/error-code.ts`, `app.exception.ts`, `src/common/filters/all-exceptions.filter.ts` |

## Reglas

- **Nunca subir secretos.** `.env` no se versiona; los valores de ejemplo van en `.env.template`. Toda variable nueva se agrega también a `env.validation.ts`, `.env.template` y la tabla del `README.md`.
- Git: una rama por fase, commits pequeños. **No hacer merge**: el usuario abre el PR, lo fusiona y hace pull.
- ESM: las importaciones relativas terminan en `.js`; no existe `__dirname` (usar `import.meta.dirname`); las pruebas usan `vi.fn()`.
- Nunca `import type` de una clase que se inyecta: la inyección necesita el tipo en tiempo de ejecución.
- Un solo `PrismaService`. Los services usan Prisma directamente (sin capas UnitOfWork/Repository).
- Errores de negocio con `AppException(ErrorCode.X)`. Las violaciones de restricciones de Prisma las traduce el filtro global (`P2002` → 409 `ERR003`, `P2003` → 409 `ERR002`, `P2025` → 404 `ERR001`); no comprobar antes de escribir.
- Listas: siempre con `orderBy` y `pageArgs()`; filtros de texto con `contains()` (sin distinguir mayúsculas).
- Fechas en UTC (`timestamptz`).
- Si cambia el comportamiento, las reglas o la configuración, actualizar `README.md` y este archivo en el mismo cambio.

## Pruebas

- Unitarias junto al código (`*.spec.ts`); e2e en `test/*.e2e-spec.ts` contra la base `fantasy_test`, que se recrea en cada ejecución. El setup aborta si `DATABASE_URL` apunta a otra base: no quitar ese resguardo.
- Prisma bloquea `migrate reset` lanzado por un agente; hace falta el consentimiento explícito del usuario (variable `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION`). No versionar esa variable.
- Las e2e arrancan la app con `setupApp()` para probar la misma configuración que `main.ts`.
- El seed no crea usuarios ni datos de prueba: cada prueba crea lo que necesita.

## Documentación de NestJS

Esta versión puede ser más nueva de lo que recuerdas: https://docs.nestjs.com/llms.txt indexa la documentación (cada capítulo en markdown añadiendo `.md`). Las skills oficiales de Nest están en `.agents/skills` y `.claude/skills`.
