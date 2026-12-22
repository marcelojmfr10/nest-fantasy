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
| Autenticación (JWT, login, bloqueo, tokens de correo) | `src/auth/` (`auth.service.ts`, `jwt-auth.provider.ts`, `user-tokens.service.ts`, `login-attempts.ts`) |
| Permisos | `src/auth/policies/` (`AdminPolicy`), `src/groups/group.policy.ts` (`GroupPolicy`), `@nestjs/authorization` |
| Perfil y listado de usuarios | `src/users/` |
| Correo (transporte y plantillas es/en) | `src/mail/` |
| Primer administrador | `scripts/create-admin.ts` |
| Catálogos | `src/countries/`, `src/teams/`, `src/tournaments/` (incluye `tournament-teams.service.ts`) |
| Imágenes (Cloudinary) | `src/storage/` (`ImageStorage`, `CloudinaryImageStorage`, `ImageUploader`), `src/common/upload/image-file.ts` |
| Transformaciones para formularios | `src/common/dto/form-transforms.ts` (`ToInt`, `ToBoolean`, `Trim`, `EmptyToNull`) |
| Partidos, cierre y puntos | `src/matches/matches.service.ts`, reglas en `src/matches/scoring.ts` |
| Grupos, miembros, unirse por código | `src/groups/` (`groups.service.ts`, `members.service.ts`, `group.policy.ts`, `empty-predictions.ts`) |
| Pronósticos, plazo de 10 min, posiciones, balance | `src/predictions/` (reglas en `prediction-window.ts`) |
| Tiempo real | `src/realtime/` (`realtime.gateway.ts`, `realtime-notifier.service.ts`, contrato en `realtime-events.ts`) |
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
- Los puntos solo los asigna `MatchesService.update` al cerrar el partido (10 por marcador exacto), dentro de una transacción con el cambio del partido. Primero 0 a todos y luego 10 a los exactos: un `NOT` con columnas nulas no seleccionaría los pronósticos vacíos.
- Un grupo y sus miembros solo los gestiona su administrador o un `ADMIN`: rutas con `@Can.Anyone()` y en el service `GroupsService.authorizeManage()` (404 si no existe, luego `GroupPolicy`). Un miembro se busca siempre dentro del grupo de la ruta.
- El código del grupo no sale en las vistas públicas (`publicGroupSelect`).
- Crear un grupo o agregar un miembro genera sus pronósticos vacíos (`createEmptyPredictions`) en la misma transacción.
- La edición de un pronóstico es un `updateMany` condicional (dueño, sin resultado, plazo, miembro activo): no separar la comprobación de la escritura. Después se consulta solo para elegir el código de error.
- Los pronósticos ajenos se ven solo cuando `arePredictionsVisible()`; la regla vive en el backend, no en el cliente.
- Las posiciones usan `$queryRaw` con `Prisma.sql` (valores siempre parametrizados, nunca `$queryRawUnsafe`).
- Si una escritura cambia miembros o partidos, avisar con `RealtimeNotifier` desde el service, después de guardar con éxito (fuera de la transacción). Los eventos llevan solo Ids, nunca datos. Un fallo al emitir se registra y no rompe la petición.
- El gateway autentica el handshake con `WsAuthenticator` (`required: false`) y sus mensajes son `@Public()`: no confiar en el usuario de un socket para nada más que su sala `user-{id}`.
- Crear un partido genera los pronósticos vacíos de los miembros de los grupos del torneo (`createMany` con `skipDuplicates`, sin consultas en bucle).
- Un id de la ruta que no existe responde 404 `ERR001` (`orNotFound()`); una referencia inválida en el body responde 400 con su código (`ERR004` país, `ERR005` equipo...).
- No hacer spread de un DTO en `data` de Prisma: listar los campos (oxlint `no-misused-spread` y evita escribir campos de más).
- En los DTO no declarar campos sin decorador de validación: con `useDefineForClassFields` existen como `undefined` y el `ValidationPipe` (`forbidNonWhitelisted`) los rechaza. El campo de archivo solo va en una clase `*Form` para `@ApiBody`.
- Imágenes: endpoints con `@AcceptsImage()` + `@ImageFile()`, y en el service `ImageUploader.save()` (sube, escribe, compensa si falla y borra la anterior) y `discard()` al borrar. En pruebas, `ImageStorage` se sustituye por `InMemoryImageStorage`.

## Autenticación y permisos

- `@nestjs/authentication` pone un guard global: toda ruta exige token salvo `@Public()` o `@Authenticate({ optional: true })`.
- `@nestjs/authorization` niega por defecto: toda ruta declara `@Public()`, `@Can.Anyone()` o `@Can(Policy, 'habilidad')`. `AuthModule` se importa antes que `AuthorizationModule` en `AppModule`.
- Escrituras de catálogos y datos de otros usuarios: `@Can(AdminPolicy, 'manage')`. Comprobaciones sobre un registro (dueño, admin del grupo) en el service, con el usuario del token.
- El usuario y su rol se leen de la base en cada petición (`JwtAuth.validate`); el token solo lleva `sub`. Nunca tomar usuario ni rol del body.
- Las respuestas de usuarios usan `authUserSelect`: nunca exponer `passwordHash`, tokens ni contadores de bloqueo.
- Login: comprobar siempre la contraseña con `PasswordHasher.verify()` antes de decidir (también sin usuario), para no revelar qué correos existen. `forgot-password` y `resend-confirmation` responden 204 siempre.
- Tokens de correo: aleatorios, de un solo uso, guardados como SHA-256 (`UserTokensService`).
- Correo: un fallo de envío se registra y no rompe la petición. En pruebas, `MailTransport` se sustituye por `InMemoryMailTransport`.
- Si cambia el comportamiento, las reglas o la configuración, actualizar `README.md` y este archivo en el mismo cambio.

## Pruebas

- Unitarias junto al código (`*.spec.ts`); e2e en `test/*.e2e-spec.ts` contra la base `fantasy_test`, que se recrea en cada ejecución. El setup aborta si `DATABASE_URL` apunta a otra base: no quitar ese resguardo.
- Prisma bloquea `migrate reset` lanzado por un agente; hace falta el consentimiento explícito del usuario (variable `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION`). No versionar esa variable.
- Helper `test/support/test-app.ts`: app con correo en memoria, `PasswordHasher` barato, `createUser()` (usuario confirmado + token) y `tokenFromMail()`. Todo endpoint de escritura nuevo necesita una prueba de permisos (usuario normal rechazado, admin o dueño aceptado).
- Las e2e arrancan la app con `setupApp()` para probar la misma configuración que `main.ts`.
- El seed no crea usuarios ni datos de prueba: cada prueba crea lo que necesita.

## Documentación de NestJS

Esta versión puede ser más nueva de lo que recuerdas: https://docs.nestjs.com/llms.txt indexa la documentación (cada capítulo en markdown añadiendo `.md`). Las skills oficiales de Nest están en `.agents/skills` y `.claude/skills`.
