# CarDealer CMS

[English](./README.md) · **Español**

CMS bilingüe (inglés / español) para un concesionario de autos: catálogo público con búsqueda de inventario y flujo guiado de reservas, más un panel de administración privado para clasificados, clientes, reservas, taxonomía y configuración del sitio.

El producto es una única aplicación Next.js 16 con renderizado en servidor, server actions, sesiones por cookie y PostgreSQL como fuente de verdad. Cada texto visible para el usuario existe en ambos idiomas desde el primer día.

---

## Índice

- [Estado actual](#estado-actual)
- [Resumen funcional](#resumen-funcional)
- [Stack tecnológico](#stack-tecnológico)
- [Arquitectura y decisiones clave](#arquitectura-y-decisiones-clave)
  - [Abstracción de almacenamiento (`StorageDriver`)](#abstracción-de-almacenamiento-storagedriver)
  - [Pipeline de imágenes de vehículos](#pipeline-de-imágenes-de-vehículos)
  - [Autenticación, 2FA y sesiones híbridas](#autenticación-2fa-y-sesiones-híbridas)
  - [Bitácora append-only](#bitácora-append-only)
  - [Paridad de internacionalización](#paridad-de-internacionalización)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Requisitos](#requisitos)
- [Arranque local](#arranque-local)
- [Variables de entorno](#variables-de-entorno)
- [Configuración de Cloudflare R2](#configuración-de-cloudflare-r2)
- [Scripts de verificación](#scripts-de-verificación)
- [Roadmap y backlog](#roadmap-y-backlog)

---

## Estado actual

**Trabajo en curso — el primer despliegue en Vercel sigue pendiente.**

| Área | Estado |
| --- | --- |
| Catálogo público (home, listado de inventario, detalle de vehículo, favoritos) | Implementado |
| Flujo de reservas (multipaso, página de éxito, bitácora de ciclo de vida) | Implementado |
| Panel de administración (dashboard, clasificados, clientes, reservas, ajustes) | Implementado |
| Autenticación (credenciales + reto OTP 2FA, rate limiting) | Implementado |
| Pipeline de medios (driver local + subidas prefirmadas a Cloudflare R2) | Implementado |
| Textos bilingües (`en` / `es`) | Implementado, con paridad mantenida |
| Despliegue de producción en Vercel | **Pendiente** |
| CORS HTTPS de producción en R2 | **Pendiente** |

### Demo en vivo

> Demo en vivo: _placeholder — el primer despliegue en Vercel todavía no se ha publicado._
>
> Cuando exista, la URL se añadirá aquí y se replicará en [`README.md`](./README.md).

---

## Resumen funcional

- **Catálogo público** — home con vehículos destacados, búsqueda inteligente (marca, modelo, año, precio, kilometraje), listado de inventario con filtros y paginación, página de detalle con carrusel de imágenes, favoritos por visitante y un flujo de reserva guiado.
- **Panel de administración** — KPIs y gráficas del dashboard, CRUD de clasificados con editor multiimagen, directorio de clientes con estado de ciclo de vida, gestión de reservas con línea de tiempo de auditoría y ajustes de ubicaciones, taxonomía (marcas, modelos, variantes) y apariencia.
- **Ciclo de vida del vehículo** — los clasificados transitan entre `DRAFT`, `LIVE`, `RESERVED`, `SOLD` y `ARCHIVED`. Entrar en `SOLD` exige cero reservas activas; salir de `SOLD` exige que no exista una reserva completada que respalde la venta. Las transiciones ocurren dentro de la misma transacción que la mutación de la reserva.
- **Gestión de medios** — hasta 20 fotos por clasificado, compresión WebP en cliente, subidas paralelas acotadas, selección de portada, reordenamiento, miniaturas con carga diferida y limpieza de almacenamiento al borrar un clasificado o descartar una subida.
- **Bilingüe por defecto** — `en` (por defecto) y `es` bajo `/[locale]`, con claves de mensajes equivalentes y códigos de validación y error traducidos.

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`) |
| Runtime UI | React `19.3.1`, React DOM `19.3.1` |
| Lenguaje | TypeScript `~6.0.2` (strict) |
| Base de datos | PostgreSQL (compatible con Neon) vía Prisma `7.10.1` + `@prisma/adapter-pg` (pool de `pg`) |
| Autenticación | Auth.js / NextAuth `5.0.0-beta.32` con `@auth/prisma-adapter`, hashing bcrypt y 2FA por OTP |
| Caché / rate limit | Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`) |
| Almacenamiento de objetos | Cloudflare R2 con `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` |
| Email transaccional | Resend (`resend`) con `@react-email/components` |
| i18n | `next-intl` `4.16.2` (`messages/en.json`, `messages/es.json`) |
| Estilos | Tailwind CSS `4.3.5` (`@tailwindcss/turbopack`), tokens semánticos OKLCH, `tw-animate-css` |
| Primitivas de UI | Base UI (`@base-ui/react`), componentes estilo shadcn, `lucide-react`, `framer-motion`, `sonner` |
| Formularios y validación | `react-hook-form` + `@hookform/resolvers` + Zod `4` |
| Gráficas | `recharts` (KPIs del dashboard) |
| Procesamiento de imágenes | `sharp` (validación en servidor), Canvas `toBlob` (compresión en cliente) |
| Herramientas | Bun `1.4.4` (solo `bun` / `bunx`), ESLint `10`, Prisma CLI `7.10.1` |

Detalles de configuración de runtime (`next.config.ts`):

- `cacheComponents: true` y `partialPrefetching: true` — toda página que lea datos de la petición debe estar detrás de un límite `<Suspense>`.
- `experimental.serverActions.bodySizeLimit: "8mb"` — la acción multipart de subida admite un archivo de 6 MB más el sobre del formulario.
- `images.remotePatterns` permite Unsplash, `vl.imgix.net` y el host público de R2 derivado de `R2_PUBLIC_BASE_URL` (sin comodines sobre el bucket).

---

## Arquitectura y decisiones clave

### Abstracción de almacenamiento (`StorageDriver`)

`src/lib/storage/types.ts` define el contrato; `src/lib/storage/index.ts` elige una implementación una sola vez por proceso a partir de `MEDIA_STORAGE_DRIVER`:

| Driver | Valor | Comportamiento |
| --- | --- | --- |
| `LocalStorageDriver` | `local` (por defecto) | Escribe en `tmp/media`, **fuera** de `public/`, con flags `wx` y validación de escape de ruta. Los archivos se sirven por la ruta `/media/[...key]`, que solo acepta claves finales `classifieds/<uuid>.<ext>` y responde `404` para claves temporales. |
| `R2StorageDriver` | `r2` | Habla con Cloudflare R2 mediante la API S3. Falla al construirse si falta cualquier variable obligatoria. |

Reglas comunes a ambos drivers:

- Las claves son UUID opacos bajo `tmp/` (temporal) o `classifieds/` (final) con extensión `jpg|png|webp|avif`.
- `promote(key)` mueve o copia un objeto temporal a una clave final y devuelve la referencia persistible; `keyFromUrl()` traduce una URL de entrega a una clave gestionada (las URLs externas se ignoran).
- El borrado es best-effort e idempotente: una clave inválida no hace nada y los fallos se registran **sin** bucket, claves, endpoint ni payloads del SDK.
- Las referencias persistidas son `/media/classifieds/<uuid>.<ext>` (local) o URLs absolutas `https://` sin credenciales — se rechazan `//host` y `http://`.
- Los objetos finales se cachean como `public, max-age=31536000, immutable`; las subidas temporales usan `no-store`.

Como el contrato de almacenamiento no depende del proveedor, una demo local y un bucket de producción comparten las mismas server actions, validación y limpieza.

### Pipeline de imágenes de vehículos

1. **Selección en cliente** — hasta `MAX_CLASSIFIED_IMAGES = 20` fotos. Los archivos de origen mayores a 12 MB se rechazan antes de empezar cualquier trabajo.
2. **Compresión opcional** — `createImageBitmap` + canvas reescalan el lado mayor a **2000 px** y codifican WebP con calidad `0.82`. La compresión la activa el usuario y, si falla, se conserva silenciosamente el archivo original.
3. **Concurrencia acotada** — un semáforo limita las subidas en vuelo a **3** (`MAX_CONCURRENT_UPLOADS`), con cola FIFO de espera y progreso por fila.
4. **Transporte de subida**
   - `r2`: `prepareClassifiedImageUploadAction` devuelve una **URL `PUT` prefirmada** válida por **300 s** (`PRESIGNED_UPLOAD_EXPIRES_SECONDS`, firmada con `@aws-sdk/s3-request-presigner`). `content-type` y `content-length` forman parte de la firma, así que la subida del navegador debe coincidir exactamente con el MIME y el tamaño declarados.
   - `local`: la acción responde `mode: "local"` y el cliente envía el archivo por la server action multipart existente.
5. **Validación en servidor** — `validateImageFile` comprueba MIME declarado, tamaño (`MAX_IMAGE_BYTES = 6 MB`), firma real (magic bytes) y dimensiones decodificables con `sharp` (`limitInputPixels`, máx. 6000 px por lado, máx. 36 MP) para bloquear bombas de descompresión. Solo se aceptan `image/jpeg`, `image/png`, `image/webp` e `image/avif`.
6. **Promoción** — al guardar, cada clave temporal se promueve a `classifieds/` dentro de la transacción del clasificado; la URL final devuelta es la que se persiste.
7. **Limpieza post-commit** — las claves temporales abandonadas y los objetos finales creados por una transacción fallida se eliminan con `Promise.allSettled`, de modo que un objeto ausente nunca aborta el resto de la limpieza. Los logs son genéricos (`[storage] delete failed`) y nunca incluyen claves, URLs ni credenciales.
8. **Orden y presentación** — la portada queda fija en el índice 0 (`isMain`, con una sola principal garantizada en código y por un índice único parcial). El resto del orden se edita con botones accesibles de subir/bajar de 40 px que también funcionan en pantallas táctiles — sin añadir dependencias de drag-and-drop. Las miniaturas usan `loading="lazy"`, así que un clasificado con 20 fotos no bloquea el primer pintado.

Todas las server actions de almacenamiento e imágenes exigen una sesión `ADMIN` autenticada con el reto 2FA completado.

### Autenticación, 2FA y sesiones híbridas

- **Credenciales + OTP.** El correo y la contraseña se verifican con bcrypt; al ser correctos el usuario obtiene una sesión que **todavía no está autorizada**. Se envía un OTP de 6 dígitos por Resend y `/auth/challenge` lo canjea por una sesión plenamente autorizada.
- **Modelo de sesión híbrido.** La cookie transporta un `Session.sessionToken` opaco; PostgreSQL (tabla `Session`) es la fuente de verdad de la expiración y de `require2fa`. Los callbacks de Auth.js leen la fila en cada refresco del token, así que revocar una sesión o reiniciar su estado 2FA no exige un logout en cliente.
- **Puerta de autorización.** `src/lib/auth/authorization.ts` resuelve uno de cuatro estados: `UNAUTHENTICATED`, `PENDING_2FA`, `FORBIDDEN` (sesión verificada sin rol administrativo) y `AUTHENTICATED`. Una sesión solo es `AUTHENTICATED` cuando el rol es `ADMIN` **y** `require2fa === false`. Las server actions y los guards de ruta dependen de esa única función, por lo que la página de reto y el panel de administración se mantienen complementarios.
- **Rate limiting.** Los intentos de login y la emisión/verificación de OTP se limitan con Upstash Redis. Las cabeceras de proxy solo se confían cuando `AUTH_TRUSTED_PROXY=true`, y `AUTH_TRUSTED_PROXY_HOPS` cuenta los saltos de confianza desde el borde.
- **Modo OTP demo.** `OTP_DEMO_MODE=true` omite el envío por Resend y devuelve el código en la respuesta de emisión para demos locales. Nunca debe activarse en producción y está previsto eliminarlo antes de fusionar a `main`.

### Bitácora append-only

El historial de reservas vive en `ReservationLifeCycle` (`reservation_lifecycle`). Cada mutación añade una fila dentro de la misma transacción que el cambio de estado o de agenda:

- `oldStatus` / `newStatus` y `oldScheduledAt` / `newScheduledAt` describen la transición.
- `actorType` (`SYSTEM`, `ADMIN`, `CUSTOMER`, `MIGRATION`), `actorId` opcional y `reason` registran quién actuó y por qué.
- `correlationId` agrupa las filas producidas por una misma petición y `changedAt` las ordena.
- El código de aplicación nunca actualiza ni borra filas; la UI de administración las consume como una línea de tiempo de solo lectura. Una transición sin efecto (mismo estado y misma agenda) se considera éxito y no añade un evento redundante.

Así, cada reserva conserva un historial reconstruible sin mutar la evidencia previa.

### Paridad de internacionalización

- El routing de `next-intl` declara `locales: ["en", "es"]` con `en` por defecto; todas las rutas viven bajo `/[locale]`.
- `messages/en.json` y `messages/es.json` deben mantener árboles de claves idénticos. Las server actions devuelven **códigos** (por ejemplo `INVALID_SIZE`, `ACTIVE_RESERVATIONS`, `SOLD_LOCKED`) y la UI los traduce con `next-intl`, así que la validación y los errores nunca se escriben a mano.
- Los esquemas Zod emiten códigos de mensaje en lugar de prosa, manteniendo traducibles los errores de formulario y de acción.
- El manejo del locale se mantiene dinámico (`await params` / `requestLocale`) para seguir siendo compatible con `cacheComponents: true`.

---

## Estructura del repositorio

```text
.
├── messages/                   # en.json / es.json (la paridad de claves es obligatoria)
├── prisma/
│   ├── schema/                 # esquema dividido: classified, customer, reservation, taxonomy, image, location, session, user
│   ├── migrations/             # migraciones SQL versionadas
│   └── seed/                   # seeds idempotentes (CSV de taxonomía, ubicaciones, admin, clasificados, imágenes)
├── src/
│   ├── app/
│   │   ├── [locale]/(site)/        # catálogo público, inventario, favoritos, flujo de reserva
│   │   ├── [locale]/(admin)/admin  # dashboard, clasificados, clientes, reservas, ajustes
│   │   ├── [locale]/(auth)/auth    # inicio de sesión, reto OTP, acceso denegado
│   │   ├── actions/                # server actions (clasificados, imágenes, clientes, reservas, auth, …)
│   │   ├── api/                    # handler de Auth.js y API de favoritos
│   │   ├── media/[...key]/         # ruta de entrega del driver local
│   │   └── schemas/                # esquemas Zod compartidos por formularios y acciones
│   ├── components/             # componentes de admin, sitio, auth y UI
│   ├── i18n/                   # routing y configuración de request de next-intl
│   ├── lib/                    # auth, drivers de storage, cliente Prisma, rate limit, OTP, utilidades
│   └── proxy.ts                # proxy de peticiones (routing por locale y autenticación)
├── docs/                       # informes de migración e higiene de datos
├── next.config.ts
├── prisma.config.ts            # directorio del esquema, ruta de migraciones y comando de seed
└── .env.example                # solo nombres de variables, sin valores reales
```

---

## Requisitos

- **Bun** `1.4.4` (declarado en `packageManager`). No uses `npm`, `npx`, `yarn` ni `pnpm`; mantén `bun.lock` como único lockfile.
- **PostgreSQL 15+** accesible mediante `DATABASE_URL` (Postgres local o una base de datos Neon).
- **Upstash Redis** para rate limiting (URL y token REST).
- Cuenta de **Resend** con un remitente verificado para el envío de OTP.
- Opcional: bucket de **Cloudflare R2** y token de API cuando `MEDIA_STORAGE_DRIVER=r2`.

---

## Arranque local

```bash
# 1) Instala dependencias (también ejecuta el postinstall de sincronización de skills de Prisma)
bun install

# 2) Crea tu archivo de entorno local a partir de la plantilla y rellénalo
cp .env.example .env
#    Nunca versiones .env ni .env.local. Esta guía solo documenta nombres de variables.

# 3) Genera el cliente Prisma y aplica las migraciones
bunx prisma generate
bunx prisma migrate deploy    # aplica las migraciones versionadas
# bunx prisma migrate dev     # úsalo en su lugar al crear una migración nueva en local

# 4) Siembra taxonomía, ubicaciones, el usuario admin y clasificados de demo
bunx prisma db seed           # ejecuta: bun ./prisma/seed/seed.ts

# 5) Arranca el servidor de desarrollo
bun dev                       # http://localhost:3000 (redirige a /en)
```

Comandos útiles:

| Comando | Propósito |
| --- | --- |
| `bun dev` | `next dev` (Turbopack) |
| `bun run build` | Build de producción |
| `bun start` | Sirve el build de producción |
| `bun run lint` | ESLint |
| `bunx prisma db seed` | Ejecuta `prisma/seed/seed.ts` |
| `bunx prisma migrate status` | Muestra migraciones aplicadas y pendientes |

Admin sembrado para desarrollo local: `admin@cardealer.com`. Su contraseña proviene de `SEED_ADMIN_PASSWORD`; si no se define, se usa el valor por defecto de desarrollo indicado en `prisma/seed/admin.seed.ts`. Cámbiala en cualquier entorno compartido o desplegado.

Nota sobre medios locales: con `MEDIA_STORAGE_DRIVER=local`, las subidas se guardan en `tmp/media` (ignorado por git, fuera de `public/`) y se sirven mediante `/media/...`. Borrar esa carpeta es seguro; la base de datos simplemente apuntará a archivos inexistentes.

---

## Variables de entorno

Copia `.env.example` y rellena los valores en local. Nunca versiones `.env` ni `.env.local`, y nunca pegues secretos reales en issues o documentación.

| Variable | Obligatoria | Ámbito | Propósito |
| --- | --- | --- | --- |
| `DATABASE_URL` | Sí | Servidor | Cadena de conexión a PostgreSQL usada por Prisma (`prisma.config.ts`) y el pool de `pg`. |
| `AUTH_SECRET` | Sí | Servidor | Secreto de firma de Auth.js. Genéralo con `openssl rand -base64 32`. |
| `AUTH_TRUSTED_PROXY` | No | Servidor | Ponlo en `true` solo detrás de un proxy controlado; habilita `x-forwarded-for` / `x-real-ip` para rate limiting. |
| `AUTH_TRUSTED_PROXY_HOPS` | No | Servidor | Saltos de proxy de confianza contados desde el borde cuando el flag anterior está activo. |
| `UPSTASH_REDIS_REST_URL` | Sí | Servidor | Endpoint REST de Upstash Redis para rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Sí | Servidor | Token REST de Upstash Redis. |
| `RESEND_API_KEY` | Sí | Servidor | API key de Resend para enviar el OTP. |
| `RESEND_FROM_EMAIL` | Sí | Servidor | Remitente verificado en Resend. |
| `OTP_DEMO_MODE` | No | Servidor | Solo desarrollo/demo: omite Resend y devuelve el OTP en la respuesta de emisión. Nunca en producción. |
| `NEXT_PUBLIC_CAR_LOGOS_BASE_URL` | No | Cliente | URL base de los logos de fabricantes; si falta se usan activos incluidos en el bundle. |
| `MEDIA_STORAGE_DRIVER` | No | Servidor | `local` (por defecto) o `r2`. Selecciona el `StorageDriver`. |
| `R2_ACCOUNT_ID` | Solo para `r2` | Servidor | Construye el endpoint `https://<account>.r2.cloudflarestorage.com`. |
| `R2_ENDPOINT` | Solo para `r2` | Servidor | Endpoint S3-compatible alternativo; cuando existe, sustituye a `R2_ACCOUNT_ID`. |
| `R2_ACCESS_KEY_ID` | Solo para `r2` | Servidor | Access key ID de R2. |
| `R2_SECRET_ACCESS_KEY` | Solo para `r2` | Servidor | Secret access key de R2. |
| `R2_BUCKET` | Solo para `r2` | Servidor | Bucket que guarda objetos temporales y finales. |
| `R2_PUBLIC_BASE_URL` | Solo para `r2` | Servidor | Host público de las URLs de entrega (sin barra final). También alimenta `images.remotePatterns` en `next.config.ts`. |
| `SEED_ADMIN_PASSWORD` | No | Servidor | Sobrescribe la contraseña del admin sembrado. No aparece en `.env.example`; solo la lee `prisma/seed/admin.seed.ts`. |

`MEDIA_STORAGE_DRIVER=r2` falla al arrancar si falta o es inválida alguna de `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL`, o una de `R2_ACCOUNT_ID` / `R2_ENDPOINT`.

---

## Configuración de Cloudflare R2

Hacen falta dos piezas independientes para que la subida desde el navegador funcione:

1. **CORS del bucket** — permite que el navegador haga `PUT` directo a la URL prefirmada.
2. **`R2_PUBLIC_BASE_URL`** — un host público de entrega (dominio propio o URL pública del bucket) para que `next/image` sirva los objetos promovidos.

Política CORS mínima del bucket (dashboard de R2 → bucket → Settings → CORS, o `wrangler r2 bucket cors put`):

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": [
        "http://localhost:3000",
        "https://your-production-domain.example"
      ],
      "AllowedMethods": ["PUT"],
      "AllowedHeaders": ["content-type", "content-length"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3600
    }
  ]
}
```

Notas:

- `AllowedOrigins` debe listar orígenes exactos — desarrollo local y dominio de producción por separado. Sustituye el dominio de producción de ejemplo antes de desplegar.
- `AllowedMethods` solo necesita `PUT`: el navegador nunca lista, lee ni copia objetos, y la promoción/limpieza ocurren en servidor con llamadas firmadas.
- `AllowedHeaders` debe cubrir `content-type`, porque la URL prefirmada lo firma y el navegador tiene que enviar ese mismo valor. `content-length` lo fija el navegador y también forma parte de la firma.
- `ExposeHeaders: ["ETag"]` permite al cliente confirmar la versión del objeto devuelta por R2.
- `MaxAgeSeconds` cachea la respuesta de preflight; `3600` es un valor seguro por defecto.
- **Nota de producción:** el origen HTTPS y el host final de entrega todavía deben validarse tras el primer despliegue en Vercel — ese punto sigue abierto en el roadmap.

---

## Scripts de verificación

Ejecútalos antes de abrir un pull request o de hacer commit en `develop`:

```bash
bunx tsc --noEmit     # chequeo de tipos sin emitir
bun run lint          # ESLint (eslint.config.mjs)
bun run build         # build de producción, detecta problemas de cacheComponents/Suspense
```

`bun run lint && bun run build` es la puerta obligatoria documentada en `AGENTS.md`. El repositorio aún no tiene un runner de tests unitarios configurado, así que el chequeo de tipos, el lint y un build completo son la red de seguridad actual.

---

## Roadmap y backlog

Estado del seguimiento en el `vault`: los puntos **1** y **2** están cerrados y el punto **4** está casi totalmente cerrado. Queda pendiente:

| Punto | Estado | Notas |
| --- | --- | --- |
| Abstracción de almacenamiento (`local` / `r2`) | Hecho | Puntos 1–2 del backlog cerrados. |
| Subidas directas prefirmadas | Hecho | `PUT` de 300 s, tipo/tamaño firmados, 6 MB por archivo. |
| UX multiimagen (20 fotos, compresión, concurrencia 3, orden, miniaturas lazy) | Hecho | Punto 4 cerrado salvo las variantes listadas abajo. |
| **Primer despliegue en Vercel** | **Pendiente** | Entornos, secretos y URL de la demo en vivo. |
| **CORS HTTPS de producción en R2** | **Pendiente** | Origen de producción exacto y validación del host público de entrega. |
| **`baseline` / squash del historial de migraciones de `customer_lifecycle`** | **Pendiente** | Consolidar el historial antes del primer baseline de producción. |
| **Variantes AVIF + placeholders `thumbhash`** | **Pendiente** | `thumbhash` ya es dependencia, pero aún no está conectado a la UI de imágenes. |
| **API móvil** | **Pendiente** | Superficie programática para un futuro cliente móvil. |
| **Rich Text Editor** | **Pendiente** | Descripciones estructuradas en lugar de texto plano. |
| **Integración `mcp.vin`** | **Pendiente** | Enriquecimiento de datos de vehículos. |
| **IA transversal** | **Pendiente** | Creación y búsqueda de anuncios asistidas por IA, fuera del alcance actual. |

---

## Licencia

Proyecto privado y propietario. Todos los derechos reservados.
