# CarDealer CMS

**English** · [Español](./README.es.md)

A bilingual (English / Spanish) car dealership CMS: a public vehicle catalog with inventory search and a guided reservation flow, plus a private administration panel for classifieds, customers, reservations, taxonomy and site settings.

The product is a single Next.js 16 application with server-side rendering, server actions, cookie-based sessions and PostgreSQL as the source of truth. Every user-facing string ships in both locales from day one.

---

## Table of contents

- [Current status](#current-status)
- [Feature overview](#feature-overview)
- [Tech stack](#tech-stack)
- [Architecture and key decisions](#architecture-and-key-decisions)
  - [Media storage abstraction (`StorageDriver`)](#media-storage-abstraction-storagedriver)
  - [Vehicle image pipeline](#vehicle-image-pipeline)
  - [Authentication, 2FA and hybrid sessions](#authentication-2fa-and-hybrid-sessions)
  - [Append-only audit trail](#append-only-audit-trail)
  - [Internationalization parity](#internationalization-parity)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Cloudflare R2 configuration](#cloudflare-r2-configuration)
- [Verification scripts](#verification-scripts)
- [Roadmap and backlog](#roadmap-and-backlog)

---

## Current status

**Work in progress — the first Vercel deployment is still pending.**

| Area | State |
| --- | --- |
| Public catalog (home, inventory listing, vehicle detail, favourites) | Implemented |
| Reservation flow (multi-step, success page, lifecycle audit) | Implemented |
| Admin panel (dashboard, classifieds, customers, reservations, settings) | Implemented |
| Auth (credentials + OTP 2FA challenge, rate limiting) | Implemented |
| Media pipeline (local driver + Cloudflare R2 presigned uploads) | Implemented |
| Bilingual copy (`en` / `es`) | Implemented, kept in parity |
| Production deploy on Vercel | **Pending** |
| Production HTTPS CORS on R2 | **Pending** |

### Live demo

> Live demo: _placeholder — the first Vercel deployment has not been published yet._
>
> When it exists, the URL will be added here and mirrored in [`README.es.md`](./README.es.md).

---

## Feature overview

- **Public catalog** — home page with featured vehicles, smart search (make, model, year, price, mileage), inventory listing with filters and pagination, vehicle detail page with image carousel, per-visitor favourites, and a guided reservation flow.
- **Admin panel** — dashboard KPIs and charts, classified CRUD with a multi-image editor, customer directory with lifecycle status, reservation management with an audit timeline, and settings for locations, taxonomy (makes, models, variants) and appearance.
- **Vehicle lifecycle** — classifieds move between `DRAFT`, `LIVE`, `RESERVED`, `SOLD` and `ARCHIVED`. Entering `SOLD` requires zero active reservations; leaving `SOLD` requires no completed reservation backing the sale. Status transitions run inside the same transaction as the reservation mutation.
- **Media management** — up to 20 photos per classified, client-side WebP compression, bounded parallel uploads, main-image selection, ordering, lazy thumbnails, and storage cleanup when a classified is deleted or an upload is discarded.
- **Bilingual by default** — `en` (default) and `es` under `/[locale]`, with matching message keys and localized validation and error codes.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`) |
| UI runtime | React `19.3.1`, React DOM `19.3.1` |
| Language | TypeScript `~6.0.2` (strict) |
| Database | PostgreSQL (Neon-compatible) via Prisma `7.10.1` + `@prisma/adapter-pg` (`pg` pool) |
| Auth | Auth.js / NextAuth `5.0.0-beta.32` with `@auth/prisma-adapter`, bcrypt hashing, OTP 2FA |
| Cache / rate limit | Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`) |
| Object storage | Cloudflare R2 via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` |
| Transactional email | Resend (`resend`) with `@react-email/components` |
| i18n | `next-intl` `4.16.2` (`messages/en.json`, `messages/es.json`) |
| Styling | Tailwind CSS `4.3.5` (`@tailwindcss/turbopack`), semantic OKLCH design tokens, `tw-animate-css` |
| UI primitives | Base UI (`@base-ui/react`), shadcn-style components, `lucide-react`, `framer-motion`, `sonner` |
| Forms & validation | `react-hook-form` + `@hookform/resolvers` + Zod `4` |
| Charts | `recharts` (dashboard KPIs) |
| Image processing | `sharp` (server validation), Canvas `toBlob` (client compression) |
| Tooling | Bun `1.4.4` (`bun` / `bunx` only), ESLint `10`, Prisma CLI `7.10.1` |

Runtime configuration highlights (`next.config.ts`):

- `cacheComponents: true` and `partialPrefetching: true` — pages that read request data must sit behind a `<Suspense>` boundary.
- `experimental.serverActions.bodySizeLimit: "8mb"` — the multipart upload action accepts a 6 MB file plus envelope overhead.
- `images.remotePatterns` allow Unsplash, `vl.imgix.net` and the R2 public host derived from `R2_PUBLIC_BASE_URL` (no bucket wildcards).

---

## Architecture and key decisions

### Media storage abstraction (`StorageDriver`)

`src/lib/storage/types.ts` defines the contract; `src/lib/storage/index.ts` selects an implementation once per process from `MEDIA_STORAGE_DRIVER`:

| Driver | Value | Behaviour |
| --- | --- | --- |
| `LocalStorageDriver` | `local` (default) | Writes to `tmp/media` **outside** `public/`, with `wx` flags and path-escape checks. Files are served by the `/media/[...key]` route, which only accepts final `classifieds/<uuid>.<ext>` keys and answers `404` for temporary keys. |
| `R2StorageDriver` | `r2` | Talks to Cloudflare R2 through the S3 API. Fails fast at construction if any required variable is missing. |

Shared rules across drivers:

- Keys are opaque UUIDs under `tmp/` (temporary) or `classifieds/` (final) with one of `jpg|png|webp|avif`.
- `promote(key)` moves or copies a temporary object to a final key and returns the persisted reference; `keyFromUrl()` maps a delivery URL back to a managed key (external URLs are ignored).
- Deletion is best-effort and idempotent: invalid keys are a no-op, and failures are logged **without** bucket names, keys, endpoints or SDK payloads.
- Persisted references are either `/media/classifieds/<uuid>.<ext>` (local) or absolute `https://` URLs without credentials — `//host` and `http://` are rejected.
- Final objects are cached as `public, max-age=31536000, immutable`; temporary uploads use `no-store`.

Because the storage contract is provider-agnostic, a local demo and a production bucket share the same server actions, validation and cleanup code paths.

### Vehicle image pipeline

1. **Client selection** — up to `MAX_CLASSIFIED_IMAGES = 20` photos. Source files above 12 MB are rejected before any work starts.
2. **Optional compression** — `createImageBitmap` + canvas rescale the longest side to **2000 px** and encode WebP at quality `0.82`. Compression is user-toggleable and silently falls back to the original file on failure.
3. **Bounded concurrency** — a semaphore caps in-flight uploads at **3** (`MAX_CONCURRENT_UPLOADS`), with a FIFO waiter queue and per-row progress.
4. **Upload transport**
   - `r2`: `prepareClassifiedImageUploadAction` returns a **presigned `PUT` URL** valid for **300 s** (`PRESIGNED_UPLOAD_EXPIRES_SECONDS`, signed with `@aws-sdk/s3-request-presigner`). `content-type` and `content-length` are part of the signature, so the browser upload must match the declared MIME type and byte size exactly.
   - `local`: the action reports `mode: "local"` and the client sends the file through the existing multipart server action.
5. **Server validation** — `validateImageFile` checks declared MIME, size (`MAX_IMAGE_BYTES = 6 MB`), real magic bytes, and decodable dimensions with `sharp` (`limitInputPixels`, max 6000 px per side, max 36 MP) to block decompression bombs. Only `image/jpeg`, `image/png`, `image/webp` and `image/avif` are accepted.
6. **Promotion** — on save, each temporary key is promoted to `classifieds/` inside the classified transaction; the returned final URL is what gets persisted.
7. **Post-commit cleanup** — temporary keys left behind and final objects created by a failed transaction are removed with `Promise.allSettled`, so one missing object never aborts the rest of the cleanup. Logs stay generic (`[storage] delete failed`) and never include keys, URLs or credentials.
8. **Ordering and presentation** — the cover image is pinned at index 0 (`isMain`, single-main enforced in code and by a partial unique index). The rest of the order is editable with accessible 40 px up/down buttons that also work on touch devices — no drag-and-drop dependency is added. Thumbnails render with `loading="lazy"`, so a 20-photo classified does not block first paint.

All storage and image server actions require an authenticated `ADMIN` session with the 2FA challenge completed.

### Authentication, 2FA and hybrid sessions

- **Credentials + OTP.** Email/password is verified with bcrypt; on success the user gets a session that is **not** yet authorized. A 6-digit OTP is emailed via Resend, and `/auth/challenge` exchanges it for a fully authorized session.
- **Hybrid session model.** The cookie carries an opaque `Session.sessionToken`; PostgreSQL (the `Session` table) is the source of truth for expiry and for `require2fa`. Auth.js callbacks read the row on every token refresh, so revoking a session or resetting its 2FA state does not require a client-side logout.
- **Authorization gate.** `src/lib/auth/authorization.ts` resolves one of four states: `UNAUTHENTICATED`, `PENDING_2FA`, `FORBIDDEN` (verified session without an admin role) and `AUTHENTICATED`. A session is only `AUTHENTICATED` when the role is `ADMIN` **and** `require2fa === false`. Server actions and route guards rely on that single function, so the challenge page and the admin panel stay complementary.
- **Rate limiting.** Login attempts and OTP issuance/verification are limited with Upstash Redis. Proxy headers are only trusted when `AUTH_TRUSTED_PROXY=true`, with `AUTH_TRUSTED_PROXY_HOPS` counting trusted hops from the edge.
- **Demo OTP mode.** `OTP_DEMO_MODE=true` skips Resend delivery and returns the code in the issuance response for local demos. It must never be enabled in production and is scheduled for removal before the `main` merge.

### Append-only audit trail

Reservation history lives in `ReservationLifeCycle` (`reservation_lifecycle`). Each mutation appends a row inside the same transaction as the status or schedule change:

- `oldStatus` / `newStatus` and `oldScheduledAt` / `newScheduledAt` capture the transition.
- `actorType` (`SYSTEM`, `ADMIN`, `CUSTOMER`, `MIGRATION`), optional `actorId` and `reason` record who acted and why.
- `correlationId` groups rows produced by a single request, and `changedAt` orders them.
- Rows are never updated or deleted by application code; the admin UI consumes them as a read-only timeline. A no-op transition (same status, same schedule) is treated as success and appends no redundant event.

This gives every reservation a reconstructable history without mutating prior evidence.

### Internationalization parity

- `next-intl` routing declares `locales: ["en", "es"]` with `en` as the default; every route lives under `/[locale]`.
- `messages/en.json` and `messages/es.json` must keep identical key trees. Server actions return **codes** (e.g. `INVALID_SIZE`, `ACTIVE_RESERVATIONS`, `SOLD_LOCKED`) and the UI maps them through `next-intl`, so validation and error text is never hardcoded.
- Zod schemas emit message codes rather than prose, keeping form and action errors translatable.
- Locale handling stays dynamic (`await params` / `requestLocale`) to remain compatible with `cacheComponents: true`.

---

## Repository layout

```text
.
├── messages/                   # en.json / es.json (key parity is mandatory)
├── prisma/
│   ├── schema/                 # split schema: classified, customer, reservation, taxonomy, image, location, session, user
│   ├── migrations/             # versioned SQL migrations
│   └── seed/                   # idempotent seeds (taxonomy CSV, locations, admin, classifieds, images)
├── src/
│   ├── app/
│   │   ├── [locale]/(site)/        # public catalog, inventory, favourites, reservation flow
│   │   ├── [locale]/(admin)/admin  # dashboard, classifieds, customers, reservations, settings
│   │   ├── [locale]/(auth)/auth    # sign-in, OTP challenge, access denied
│   │   ├── actions/                # server actions (classifieds, images, customers, reservations, auth, …)
│   │   ├── api/                    # Auth.js handler and favourites API
│   │   ├── media/[...key]/         # local driver delivery route
│   │   └── schemas/                # Zod schemas shared by forms and actions
│   ├── components/             # admin, site, auth and UI components
│   ├── i18n/                   # next-intl routing and request config
│   ├── lib/                    # auth, storage drivers, Prisma client, rate limit, OTP, helpers
│   └── proxy.ts                # request proxy (locale and auth-aware routing)
├── docs/                       # migration and data-hygiene reports
├── next.config.ts
├── prisma.config.ts            # schema dir, migrations path and seed command
└── .env.example                # variable names only, no real values
```

---

## Requirements

- **Bun** `1.4.4` (declared in `packageManager`). Do not use `npm`, `npx`, `yarn` or `pnpm`; keep `bun.lock` as the only lockfile.
- **PostgreSQL 15+** reachable through `DATABASE_URL` (local Postgres or a Neon database).
- **Upstash Redis** database for rate limiting (REST URL + token).
- **Resend** account with a verified sender for OTP email.
- Optional: **Cloudflare R2** bucket and API token when `MEDIA_STORAGE_DRIVER=r2`.

---

## Local setup

```bash
# 1) Install dependencies (also runs the Prisma postinstall skill sync)
bun install

# 2) Create your local environment file from the template and fill it in
cp .env.example .env
#    Never commit .env or .env.local. This guide only documents variable names.

# 3) Generate the Prisma client and apply migrations
bunx prisma generate
bunx prisma migrate deploy    # apply committed migrations
# bunx prisma migrate dev     # use instead when authoring a new migration locally

# 4) Seed taxonomy, locations, the admin user and demo classifieds
bunx prisma db seed           # runs: bun ./prisma/seed/seed.ts

# 5) Start the dev server
bun dev                       # http://localhost:3000 (redirects to /en)
```

Useful commands:

| Command | Purpose |
| --- | --- |
| `bun dev` | `next dev` (Turbopack) |
| `bun run build` | Production build |
| `bun start` | Serve the production build |
| `bun run lint` | ESLint |
| `bunx prisma db seed` | Run `prisma/seed/seed.ts` |
| `bunx prisma migrate status` | Show applied and pending migrations |

Seeded admin for local development: `admin@cardealer.com`. Its password comes from `SEED_ADMIN_PASSWORD`, falling back to the development default defined in `prisma/seed/admin.seed.ts`. Change it for any shared or deployed environment.

Local media note: with `MEDIA_STORAGE_DRIVER=local`, uploads land in `tmp/media` (git-ignored, outside `public/`) and are served through `/media/...`. Deleting that folder is safe; the database will simply point at missing files.

---

## Environment variables

Copy `.env.example` and fill in the values locally. Never commit `.env` or `.env.local`, and never paste real secrets into issues or documentation.

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | Server | PostgreSQL connection string used by Prisma (`prisma.config.ts`) and the `pg` pool. |
| `AUTH_SECRET` | Yes | Server | Auth.js signing secret. Generate with `openssl rand -base64 32`. |
| `AUTH_TRUSTED_PROXY` | No | Server | Set to `true` only behind a controlled proxy; enables `x-forwarded-for` / `x-real-ip` for rate limiting. |
| `AUTH_TRUSTED_PROXY_HOPS` | No | Server | Trusted proxy hops counted from the edge when the flag above is enabled. |
| `UPSTASH_REDIS_REST_URL` | Yes | Server | Upstash Redis REST endpoint for rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Yes | Server | Upstash Redis REST token. |
| `RESEND_API_KEY` | Yes | Server | Resend API key for OTP delivery. |
| `RESEND_FROM_EMAIL` | Yes | Server | Verified Resend sender address. |
| `OTP_DEMO_MODE` | No | Server | Development/demo only: skips Resend and returns the OTP in the issuance response. Never enable in production. |
| `NEXT_PUBLIC_CAR_LOGOS_BASE_URL` | No | Client | Base URL for manufacturer logos; falls back to bundled/inline assets. |
| `MEDIA_STORAGE_DRIVER` | No | Server | `local` (default) or `r2`. Selects the `StorageDriver`. |
| `R2_ACCOUNT_ID` | Only for `r2` | Server | Builds the endpoint `https://<account>.r2.cloudflarestorage.com`. |
| `R2_ENDPOINT` | Only for `r2` | Server | Alternative S3-compatible endpoint; overrides `R2_ACCOUNT_ID` when set. |
| `R2_ACCESS_KEY_ID` | Only for `r2` | Server | R2 access key ID. |
| `R2_SECRET_ACCESS_KEY` | Only for `r2` | Server | R2 secret access key. |
| `R2_BUCKET` | Only for `r2` | Server | Bucket that stores temporary and final objects. |
| `R2_PUBLIC_BASE_URL` | Only for `r2` | Server | Public host for delivered URLs (no trailing slash). Also feeds `images.remotePatterns` in `next.config.ts`. |
| `SEED_ADMIN_PASSWORD` | No | Server | Overrides the seeded admin password. Not listed in `.env.example`; read only by `prisma/seed/admin.seed.ts`. |

`MEDIA_STORAGE_DRIVER=r2` fails fast at startup if `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL`, or one of `R2_ACCOUNT_ID` / `R2_ENDPOINT` is missing or invalid.

---

## Cloudflare R2 configuration

Two independent pieces are needed for browser uploads to work:

1. **Bucket CORS** — allows the browser to `PUT` directly to the presigned URL.
2. **`R2_PUBLIC_BASE_URL`** — a public delivery host (custom domain or R2 public bucket URL) so `next/image` can serve promoted objects.

Minimal CORS policy for the bucket (R2 dashboard → bucket → Settings → CORS, or `wrangler r2 bucket cors put`):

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

Notes:

- `AllowedOrigins` must list exact origins — local development and the production domain separately. Replace the placeholder production domain before deploying.
- `AllowedMethods` only needs `PUT`: the browser never lists, reads or copies objects, and promotion/cleanup happen server-side with signed API calls.
- `AllowedHeaders` must cover `content-type`, because the presigned URL signs it and the browser has to send the same value. `content-length` is set by the browser and is part of the signature as well.
- `ExposeHeaders: ["ETag"]` lets the client confirm the object version returned by R2.
- `MaxAgeSeconds` caches the preflight response; `3600` is a safe default.
- **Production note:** the HTTPS origin and the final delivery host still need validation after the first Vercel deploy — that item is open in the roadmap.

---

## Verification scripts

Run these before opening a pull request or committing to `develop`:

```bash
bunx tsc --noEmit     # type check without emitting
bun run lint          # ESLint (eslint.config.mjs)
bun run build         # production build, catches cacheComponents/Suspense issues
```

`bun run lint && bun run build` is the required gate documented in `AGENTS.md`. There is no unit-test runner configured in this repository yet, so type checking, linting and a full build are the current safety net.

---

## Roadmap and backlog

Backlog tracking (vault) status: items **1** and **2** are closed, and item **4** is almost entirely closed. What remains:

| Item | Status | Notes |
| --- | --- | --- |
| Media storage abstraction (`local` / `r2`) | Done | Backlog points 1–2 closed. |
| Presigned direct uploads | Done | 300 s `PUT`, signed type/size, 6 MB per file. |
| Multi-image UX (20 photos, compression, concurrency 3, ordering, lazy thumbnails) | Done | Item 4 closed except the variants listed below. |
| **First deploy on Vercel** | **Pending** | Environments, secrets and the live demo URL. |
| **Production HTTPS CORS on R2** | **Pending** | Exact production origin and public delivery host validation. |
| **`baseline` / squash of the `customer_lifecycle` migration history** | **Pending** | Consolidate migration history before the first production baseline. |
| **AVIF variants + `thumbhash` placeholders** | **Pending** | `thumbhash` is already a dependency but not wired into the image UI. |
| **Mobile API** | **Pending** | Programmatic surface for a future mobile client. |
| **Rich Text Editor** | **Pending** | Structured descriptions instead of plain text. |
| **`mcp.vin` integration** | **Pending** | Vehicle data enrichment. |
| **Transversal AI** | **Pending** | AI-assisted listing creation and search, outside the current scope. |

---

## License

Private, proprietary project. All rights reserved.
