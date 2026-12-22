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
ADMIN_EMAIL=admin@ejemplo.com ADMIN_PASSWORD='Clave#2026' npm run create-admin
npm run start:dev
```

- API: `http://localhost:3000/api`
- Documentación OpenAPI (fuera de producción): `http://localhost:3000/docs`
- Salud: `GET /api/health`
- Correos de desarrollo (Mailpit): `http://localhost:8025`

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
| `npm run create-admin` | Crea el primer ADMIN o asciende uno existente (`ADMIN_EMAIL`, `ADMIN_PASSWORD`; opcionales `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `ADMIN_COUNTRY`) |

## Variables de entorno

Ver `.env.template`. La app valida las variables al arrancar y se detiene si falta alguna.

| Variable | Uso |
|---|---|
| `NODE_ENV` | `development`, `test` o `production` |
| `PORT` | Puerto HTTP (3000) |
| `DATABASE_URL` | Cadena de conexión de Postgres |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma. Vacío permite cualquiera (solo desarrollo) |
| `JWT_SECRET` | Clave HS256, mínimo 32 caracteres (`openssl rand -base64 48`) |
| `JWT_EXPIRES_IN` | Vigencia del token: `15m`, `12h`, `7d`... (7d) |
| `FRONTEND_URL` | Base de los enlaces de los correos (`/confirm-email?token=`, `/reset-password?token=`) |
| `MAIL_PROVIDER` | `smtp` (desarrollo, Mailpit) o `resend` (producción) |
| `MAIL_FROM` | Remitente, p. ej. `Fantasy <no-reply@tu-dominio.com>` (con Resend, de un dominio verificado) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS` | SMTP. Mailpit: `localhost`, `1025`, sin usuario, `never` |
| `RESEND_API_KEY` | Obligatoria con `MAIL_PROVIDER=resend` |
| `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>` (panel de Cloudinary > API Keys). Sin ella la API arranca, pero subir imágenes responde 503 |
| `AUTH_THROTTLE_LIMIT` | Peticiones por minuto y por IP a `/api/auth/*` (10) |

## Autenticación

- `POST /api/auth/register`: crea un `USER`. Solo con token de un `ADMIN` se puede crear otro `ADMIN`. Envía el correo de confirmación.
- `POST /api/auth/confirm-email` `{ token }`, `POST /api/auth/resend-confirmation` `{ email }`.
- `POST /api/auth/login` `{ email, password }` devuelve `{ accessToken, expiresIn, user }`. Enviar después `Authorization: Bearer <accessToken>`.
  - `ERR006` credenciales incorrectas (igual para correo desconocido), `ERR007` cuenta bloqueada 5 minutos tras 3 fallos, `ERR008` correo sin confirmar.
- `POST /api/auth/forgot-password` `{ email }` (responde 204 aunque el correo no exista) y `POST /api/auth/reset-password` `{ token, newPassword }`.
- Los tokens de los correos son de un solo uso: confirmación 24 h, recuperación 1 h (`ERR020` si no sirven).
- Contraseña: 8 caracteres o más, con mayúscula, minúscula, dígito y símbolo.
- Cuenta: `GET /api/users/me`, `PATCH /api/users/me`, `POST /api/users/me/password` `{ currentPassword, newPassword }`. `GET /api/users` (paginado) solo para `ADMIN`.

## Correo

En desarrollo los correos van a Mailpit (`http://localhost:8025`), que no los entrega a nadie. En producción se usa [Resend](https://resend.com) con `MAIL_PROVIDER=resend` y `RESEND_API_KEY`: no hay contraseñas de una cuenta personal en la configuración. El remitente debe pertenecer a un dominio verificado en Resend.

## Catálogos

Lectura para cualquier usuario autenticado; escritura solo `ADMIN`.

| Recurso | Endpoints |
|---|---|
| Países | `GET /api/countries`, `GET /api/countries/options` (público), `GET /api/countries/:id`, `POST`, `PATCH /:id`, `DELETE /:id` |
| Equipos | `GET /api/teams`, `GET /api/teams/options?countryId=`, `GET /api/teams/:id`, `POST`, `PATCH /:id`, `DELETE /:id` |
| Torneos | `GET /api/tournaments`, `GET /api/tournaments/options` (activos), `GET /api/tournaments/:id`, `POST`, `PATCH /:id`, `DELETE /:id` |
| Equipos de un torneo | `GET /api/tournaments/:id/teams`, `GET /api/tournaments/:id/teams/options`, `POST /api/tournaments/:id/teams` `{ teamId }`, `DELETE /api/tournaments/:id/teams/:teamId` |

- Borrar algo con registros relacionados responde 409 `ERR002`; un nombre repetido, 409 `ERR003`.

## Partidos

| Endpoint | Quién |
|---|---|
| `GET /api/tournaments/:id/matches` (abiertos primero, por fecha) | autenticado |
| `GET /api/matches/:id` | autenticado |
| `POST /api/tournaments/:id/matches` `{ date, localId, visitorId, isActive? }` | `ADMIN` |
| `PATCH /api/matches/:id` | `ADMIN` |
| `DELETE /api/matches/:id` | `ADMIN` |

- Local y visitante deben ser distintos y estar inscritos en el torneo (`ERR010`, `ERR011`).
- Al crear un partido se generan los pronósticos vacíos de todos los miembros de los grupos del torneo.
- **Cierre:** al enviar `goalsLocal` y `goalsVisitor`, el partido se cierra y, en la misma transacción, cada pronóstico recibe 10 puntos si acierta el marcador exacto y 0 en otro caso. Corregir el resultado recalcula los puntos. Enviar los dos en `null` reabre el partido y quita los puntos. Un solo marcador responde 400.
- Borrar un partido elimina sus pronósticos vacíos; si alguien ya pronosticó, responde 409 `ERR002`.

## Grupos y miembros

| Endpoint | Quién |
|---|---|
| `GET /api/groups` (mis grupos, con código) | autenticado |
| `GET /api/groups/public` (activos) y `GET /api/groups/:id` | público, sin código |
| `GET /api/groups/by-code/:code` (vista previa) | autenticado |
| `POST /api/groups` `{ name, tournamentId, remarks? }` + imagen | cualquier usuario (queda como administrador del grupo) |
| `PATCH /api/groups/:id` `{ name?, remarks?, isActive? }` + imagen, `DELETE /api/groups/:id` | administrador del grupo o `ADMIN` |
| `POST /api/groups/join` `{ code }` | autenticado |
| `GET /api/groups/:id/members`, `GET /api/groups/:id/members/me` | autenticado |
| `POST /api/groups/:id/members` `{ userId, isActive? }`, `PATCH /api/groups/:id/members/:memberId` `{ isActive }` | administrador del grupo o `ADMIN` |

- El código (6 caracteres, sin 0/O ni 1/I) solo lo ven los miembros: es lo que permite unirse.
- Al unirse por código la membresía queda inactiva hasta que el administrador del grupo la active. Agregado por el administrador, queda activo salvo que se indique lo contrario.
- Al crear el grupo o entrar un miembro se generan sus pronósticos vacíos para todos los partidos del torneo.
- Solo se puede crear un grupo de un torneo activo (`ERR009`). El torneo de un grupo no cambia.
- Borrar un grupo elimina sus miembros y pronósticos vacíos; si hay pronósticos con marcador responde 409 `ERR002` (desactivarlo en su lugar).
- La lista de miembros no incluye correo ni teléfono.

## Pronósticos y posiciones

| Endpoint | Quién |
|---|---|
| `GET /api/groups/:id/predictions/me` (abiertos primero, con `isOpen`) | autenticado |
| `PATCH /api/predictions/:id` `{ goalsLocal, goalsVisitor }` | solo el dueño |
| `GET /api/groups/:id/predictions/me/balance` (partidos con resultado y `totalPoints`) | autenticado |
| `GET /api/groups/:id/matches/:matchId/predictions` | miembros del grupo o `ADMIN` |
| `GET /api/groups/:id/positions` | público |

- Un pronóstico solo se edita si el partido no tiene resultado, faltan más de 10 minutos y el dueño está activo en el grupo (`ERR018`, `ERR019`). Un pronóstico ajeno responde 404 `ERR016`. Los dos marcadores van juntos; los dos en `null` borran el pronóstico.
- Los pronósticos de los demás en un partido se ven cuando ya no se pueden cambiar (10 minutos antes o con resultado): antes responde 403 `ERR021`. Quien no es miembro recibe 403 `ERR022`.
- Posiciones: suma de puntos por usuario, ordenada por puntos, nombre y apellido. Los empates comparten posición y filtrar por nombre no cambia la posición.

## Tiempo real

socket.io en el namespace `/realtime` (ruta por defecto `/socket.io`), con los mismos orígenes CORS que la API. Los eventos solo llevan Ids: el cliente vuelve a pedir los datos por REST.

```ts
const socket = io(`${apiUrl}/realtime`, { auth: { token } }); // token opcional
await socket.emitWithAck('subscribeGroup', { groupId }); // { ok: true }
socket.on('matchChanged', ({ tournamentId, matchId }) => recargar());
```

| Mensaje del cliente | Efecto |
|---|---|
| `subscribeGroup { groupId }` | entra en las salas del grupo y de su torneo |
| `unsubscribeGroup { groupId }` | sale del grupo (y del torneo si ningún otro grupo suscrito lo comparte) |

| Evento del servidor | Cuándo | Sala |
|---|---|---|
| `membersChanged { groupId }` | alguien se une, lo agregan o lo activan o desactivan | grupo |
| `matchChanged { tournamentId, matchId }` | se crea, edita, cierra o borra un partido | torneo |
| `groupsChanged` | al usuario lo agregan a un grupo | usuario (requiere token) |

Se admiten conexiones anónimas (la vista pública de posiciones se actualiza). Un token inválido conecta como anónimo.

## Imágenes

Equipos, torneos y grupos aceptan JSON o `multipart/form-data` con una imagen opcional en el campo `image` (jpeg, png o webp, máximo 2 MB; el tipo se comprueba por el contenido). Se guardan en Cloudinary en `fantasy/<carpeta>`. Al reemplazar o borrar, se elimina la imagen anterior; si falla la escritura en la base, se elimina la recién subida.

## Convenciones de la API

- Prefijo `/api`.
- Listas paginadas con `?page=1&limit=10&filter=texto` (máximo 200 por página). Respuesta: `{ data, meta: { total, page, limit, pages } }`.
- Errores: `{ statusCode, code?, message }`. `code` es un código de dominio `ERRxxx` (ver `src/common/errors/error-code.ts`).

## Pruebas e2e

Se ejecutan contra la base `fantasy_test` del contenedor (la crea `docker/init/01-test-db.sql`). Antes de cada ejecución, `test/global-setup.ts` la recrea con `prisma migrate reset --force` y siembra los países. **Aborta si `DATABASE_URL` no apunta a `fantasy_test`**, para no borrar otra base. Otra URL de pruebas: variable `TEST_DATABASE_URL`.
