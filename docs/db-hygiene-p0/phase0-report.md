# Fase 0 — Higiene previa de datos y código (CarDealer CMS)

- **Rama:** `feature/db-hygiene-p0`
- **Base validada:** `cardealer_db` en `localhost:5432` (15 tablas), `DATABASE_URL` tomada de `.env`.
- **Alcance:** inventario de uso, respaldo local verificado y validaciones SQL de solo lectura.
- **Fuera de alcance (vault):** integración de IA, refactor global de temas y rate limiting adicional en auth.
- **Script reproducible:** [`preflight.sql`](./preflight.sql) — todo dentro de `BEGIN TRANSACTION READ ONLY` + `ROLLBACK`.

---

## 1. Inventario de uso real en código (`src/` + `prisma/`)

| Campo | Tabla | Estado de uso | Archivos (ruta relativa a la raíz) |
|---|---|---|---|
| `normalized_email` | `customers` | **Uso activo (lectura + escritura)** — se calcula con `normalizeCustomerEmail`, se busca con `OR [normalizedEmail, email insensitive]` y se persiste en `create`/`update`. | `src/app/actions/customer.action.ts:96`, `:118`, `:139`, `:159`; `prisma/schema/customer.prisma:6` |
| `normalized_email` | `newsletter_subscriptions` | **Uso activo (lectura + escritura)** — búsqueda por normalizado, `findUnique` por clave única y creación/actualización con `normalizedEmail`. | `src/app/actions/subscribe.action.ts:69`, `:78`, `:86`, `:98`, `:155`; `prisma/schema/newsletter_subscription.prisma:11` |
| `views` | `classifieds` | **Solo lectura/UI detectable** — se selecciona y se muestra en la tabla de admin; no hay `increment`/`update` de `views` en `src/`. Escritura solo en seed. | `src/app/[locale]/(admin)/admin/classifieds/page.tsx:127`, `:161`; `src/components/admin/classifieds/classifieds-table.tsx:180`, `:258`; `prisma/seed/classifieds.seed.ts:245` |
| `business_hours` | `locations` | **Solo lectura/UI** — se incluye en el `select` de ubicaciones; el literal mostrado en UI viene de `messages/*` (`businessHours`), no del campo. Sin consumidor directo de la propiedad. | `src/lib/locations.ts:31`; `src/config/types.ts:22`; `prisma/schema/location.prisma:11`; textos en `messages/en.json:707` / `messages/es.json:707` |
| `latitude` / `longitude` | `locations` | **Uso activo** — construyen la consulta del mapa y los enlaces externos, con fallback a la dirección. | `src/lib/locations.ts:32-33`; `src/components/layout/location-map-phone.tsx:36-42` |
| `timezone` | `locations` | **Sin uso detectable en `src/`** — solo esquema y migración. Candidato a revisión **P1** (no eliminar sin decisión de producto). | `prisma/schema/location.prisma:13`; `prisma/migrations/20261218181416_expand_customer_lifecycle/migration.sql:28` |
| `features` | `classifieds` | **Uso activo (lectura + escritura)** — se lee al editar (`featuresText: features.join(", ")`) y se reconstruye desde el formulario/acción. | `src/app/[locale]/(admin)/admin/classifieds/edit/[id]/page.tsx:80`, `:150`; `src/components/admin/classifieds/classified-form.tsx:60`, `:1419-1428`; `prisma/schema/classified.prisma:28` |
| `is_main` | `images` | **Uso activo (lectura + escritura)** — se ordena por `isMain desc` en inventario/admin y se recalcula al crear/actualizar (una sola principal en la lógica de aplicación), sin garantía a nivel de base de datos. | `src/app/actions/classified.action.ts:205`, `:239`, `:351`, `:399`; `src/components/admin/classifieds/classified-form.tsx:239`, `:806`, `:818`, `:1540`; `src/app/[locale]/(site)/inventory/page.tsx:237`; `prisma/schema/image.prisma:9` |
| `yearStart` / `yearEnd` | `model_variants` | **Uso activo en `prisma/` (seed/upsert)** — `taxonomy.seed.ts` los escribe desde el CSV y `classifieds.seed.ts` los usa para acotar el año. **Sin uso detectable en `src/`.** | `prisma/seed/taxonomy.seed.ts:108-115`; `prisma/seed/classifieds.seed.ts:201-202`, `:206-210`; `prisma/schema/taxonomy.prisma:31-32` |

**Sin hallazgos de desalineación con el esquema.** Los nombres físicos verificados en PostgreSQL coinciden con Prisma: `normalized_email`, `is_main`, `business_hours`, `odo_reading`, `price`, `views`, `classified_id`, `subscribed_at`, `terms_accepted`; y `model_variants."yearStart"` / `"yearEnd"` existen como columnas camelCase entrecomilladas (sin `@map`).

### Nota de alcance sobre `views`, `business_hours`, `timezone` y `yearStart`/`yearEnd`

«Sin uso detectable» significa ausencia de referencias en el código inspeccionado, no prueba de que el dato sea inútil. `views` es un contador que hoy solo se puebla por seed; si P0/P1 espera métricas reales, hace falta instrumentación (fuera de Fase 0).

---

## 2. Respaldo local (ejecutado y verificado)

Destino **fuera del repositorio**: `$HOME/cardealer-cms-backups/`. El dump contiene datos personales; no debe versionarse.

```bash
# 1) Crear directorio privado fuera del repo
mkdir -p "$HOME/cardealer-cms-backups"
umask 077

# 2) Quitar el query string de Prisma (?schema=public): psql/pg_dump no lo aceptan
DB_URL=$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | sed 's/^"//; s/"$//; s/?.*$//')

# 3) Dump en formato custom (restaurable con pg_restore, selectivo)
DUMP="$HOME/cardealer-cms-backups/cardealer_db-$(date +%Y%m%d-%H%M%S).dump"
pg_dump "$DB_URL" --format=custom --no-owner --no-privileges --file="$DUMP"
echo "$DUMP"

# 4) Verificación mínima: el TOC debe abrirse y contener las 15 tablas
pg_restore --list "$DUMP" > /dev/null && echo "TOC OK"
pg_restore --list "$DUMP" | grep -c 'TABLE DATA'

# 5) Verificación fuerte (opcional pero recomendada): restaurar en una base temporal
createdb cardealer_restore_check
pg_restore --dbname=cardealer_restore_check --no-owner --no-privileges "$DUMP"
psql cardealer_restore_check -Atc "select count(*) from classifieds;"
dropdb cardealer_restore_check
```

**Resultado real de esta sesión**

- Archivo: `/home/developer/cardealer-cms-backups/cardealer_db-20261219-125925.dump`
- Tamaño: `257 642` bytes, permisos `-rw-------` (600).
- `pg_restore --list` finaliza correctamente y lista **15 entradas `TABLE DATA`** (coincide con las 15 tablas del esquema `public`).
- El paso 5 (restauración en base temporal) **no se ejecutó**: requiere crear/borrar una base, lo que queda fuera del alcance de solo lectura de esta fase. Queda como verificación obligatoria antes de aplicar la migración P0.

---

## 3. Validaciones SQL pre-migración (ejecutadas, solo lectura)

Script completo: [`preflight.sql`](./preflight.sql). Resumen del resultado sobre `cardealer_db` (32 anuncios, 2 clientes, 138 imágenes, 1 337 modelos, 11 275 variantes, 2 reservas, 1 suscripción):

| Verificación | Hallazgos |
|---|---|
| `customers.email_collisions` (caja/espacios) | **0** |
| `customers.normalized_email_collisions` | **0** |
| `customers.normalized_email_null` | **0** (2/2 poblados) |
| `customers.normalized_email_mismatch` (vs. CHECK) | **0** |
| `newsletter_subscriptions.normalized_email_collisions` | **0** |
| `newsletter_subscriptions.email_collisions` | **0** |
| `classifieds.slug_duplicates` | **0** |
| `classifieds.vin_duplicates` | **0** |
| `classifieds.negative_numbers` (`price`/`odo_reading`/`views` < 0) | **0** |
| `images.multi_main` (más de una principal por anuncio) | **0** |
| `images.classified_without_main` | **0** |
| `reservations.confirmed_without_terms` | **0** |
| `newsletter_subscriptions.subscribed_without_date` | **0** |
| `model_variants.invalid_year_range` (`yearEnd` < `yearStart`) | **0** |
| `models.duplicate_name_per_make` | **0** |
| `model_variants.duplicate_name_per_model` | **0** |

Además: los 32 anuncios tienen al menos una imagen (0 anuncios sin imágenes), por lo que no hay huecos para el índice parcial.

Las consultas de detalle del script siguen siendo necesarias en cada ejecución: el estado limpio de hoy no garantiza que el entorno donde se aplique P0 (p. ej. una copia de staging) lo esté.

---

## 4. Hallazgo de configuración (corregido)

`prisma.config.ts` declaraba `schema: "prisma/schema"` (directorio) sin fijar `migrations.path`. Consecuencia: `bunx prisma migrate status` reportaba **«No migration found in prisma/migrations»** aunque la base sí tenía las 2 migraciones aplicadas en `_prisma_migrations`. Un `prisma migrate dev/deploy` posterior habría buscado las migraciones en `prisma/schema/migrations`, arriesgando un baseline incorrecto justo antes de P0.

Corrección aplicada (no destructiva):

```ts
migrations: {
  path: "prisma/migrations",
  seed: "bun ./prisma/seed/seed.ts",
},
```

Verificación posterior:

- `bunx prisma migrate status` → **«2 migrations found in prisma/migrations» / «Database schema is up to date!»**
- `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code --script` → **«This is an empty migration.»** (sin drift base ↔ esquema).
- Nota Prisma 7: `--from-url` fue eliminado; usar `--from-config-datasource` o `--from-migrations`.


---

## 5. Dictamen de entrada a Fase 1 (P0)

### Estado de los índices objetivo

| Índice P0 | Estado actual en la base | Riesgo |
|---|---|---|
| `images (classified_id) WHERE is_main = true` | **No existe**. Solo `images_pkey` sobre `id`. | Crearlo es seguro **hoy**: 0 anuncios con múltiples principales. |
| `models (name, make_id)` | **Ya existe** `models_name_make_id_key` (único). | Si P0 lo declara «add-only» sin `IF NOT EXISTS`, el `CREATE UNIQUE INDEX` fallará por nombre duplicado; debe ser no-op o `IF NOT EXISTS`. |
| `model_variants (name, model_id)` | **Ya existe** `model_variants_name_model_id_key` (único). | Igual: evitar recreación y drift. |
| `classifieds.slug` / `classifieds.vin` | Ya existen `classifieds_slug_key` y `classifieds_vin_key` (único; `vin` nullable). | No requieren acción; solo vigilar colisiones si se recrean. |

### Checklist Go / No-Go

**Go (todo debe cumplirse)**

- [x] Rama `feature/db-hygiene-p0` activa y árbol limpio al iniciar.
- [x] Inventario de campos cerrado, sin desalineaciones esquema ↔ código.
- [x] `preflight.sql` ejecutado sin errores y con **0 hallazgos** en las 16 verificaciones.
- [x] `images.multi_main = 0` → el índice único parcial es creable sin limpieza.
- [x] `images.classified_without_main = 0` y 0 anuncios sin imágenes.
- [x] `models` y `model_variants` sin duplicados y ya con índices únicos.
- [x] Respaldo creado fuera del repo (257 KB, modo 600) y TOC verificable con `pg_restore --list`.
- [x] `prisma migrate status` reconoce las 2 migraciones y reporta esquema al día.
- [x] `prisma migrate diff` base ↔ esquema = migración vacía (sin drift).
- [ ] Restauración del dump en base temporal verificada (`createdb` + `pg_restore` + conteo + `dropdb`). **Pendiente y obligatoria antes de aplicar P0.**
- [x] Definición exacta de la migración P0 revisada: nombres de índice, `IF NOT EXISTS`, y confirmación de que los índices de `models`/`model_variants` ya existen (no recrear). Ver [`phase1-p0-migration.md`](./phase1-p0-migration.md).

**No-Go (cualquiera bloquea)**

- `images.multi_main > 0`: exige decidir qué imagen queda como principal (dejar `is_main = false` en el resto) antes de crear el índice.
- Duplicados `(name, make_id)` o `(name, model_id)` con la colación/igualdad que usará el índice: requiere consolidar entidades y reasignar FKs.
- Dump ausente, `pg_restore --list` falla o restauración de prueba falla.
- `prisma migrate status` vuelve a no ver `prisma/migrations` (regresión de `migrations.path`).
- Drift no vacío entre base y esquema.

### Limpieza previa mínima / siguientes pasos (Act Mode)

1. Ejecutar la restauración de prueba del dump en una base temporal y borrarla.
2. Repetir `preflight.sql` contra la base exacta donde se aplicará P0 (no solo `cardealer_db`).
3. Redactar la migración P0 **add-only** con `CREATE UNIQUE INDEX IF NOT EXISTS "images_one_main_per_classified_uidx" ON "images" ("classified_id") WHERE "is_main" = true;` y sin tocar `models`/`model_variants` (sus índices ya existen).
4. Aplicar y verificar con `bun run lint && bun run build` según convención del repo.

### Candidatos a revisión P1 (no bloquean P0)

- `locations.timezone`: sin uso en `src/`; decidir si se consume en UI o se documenta como reservado.
- `locations.business_hours`: el texto visible viene de i18n, no del campo; aclarar la fuente de verdad.
- `classifieds.views`: solo lectura en UI y escritura en seed; falta instrumentación real del contador.
- `model_variants.yearStart`/`yearEnd`: usados por seeds, no por la aplicación; validar si el catálogo debe filtrar por rango.

