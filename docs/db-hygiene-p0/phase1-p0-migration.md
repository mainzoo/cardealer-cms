# Fase 1 (P0) — Migración add-only de índices

- **Rama:** `feature/db-hygiene-p0`
- **Migración:** `prisma/migrations/20261219140000_add_image_taxonomy_indexes/migration.sql`
- **Base verificada:** `cardealer_db` (`localhost:5432`)
- **Naturaleza:** solo `CREATE INDEX` / `CREATE UNIQUE INDEX`. Sin `DELETE`, `TRUNCATE`, `UPDATE`, `ALTER COLUMN` ni reescritura de datos.

## 1. Cambios

### Schema Prisma

- `prisma/schema/image.prisma`: `@@index([classifiedId], map: "images_classified_id_idx")`.
- `prisma/schema/taxonomy.prisma`:
  - `Model`: `@@index([makeId], map: "models_make_id_idx")`.
  - `ModelVariant`: `@@index([modelId], map: "model_variants_model_id_idx")`.
- Los `@@unique([name, makeId])` y `@@unique([name, modelId])` existentes **no se tocaron**: sus índices únicos ya existían en la base.

### Migración SQL

```sql
CREATE INDEX IF NOT EXISTS "images_classified_id_idx" ON "images" ("classified_id");
CREATE INDEX IF NOT EXISTS "models_make_id_idx" ON "models" ("make_id");
CREATE INDEX IF NOT EXISTS "model_variants_model_id_idx" ON "model_variants" ("model_id");
CREATE UNIQUE INDEX IF NOT EXISTS "images_one_main_per_classified_uidx"
    ON "images" ("classified_id") WHERE "is_main" = true;
```

El índice parcial es la sintaxis válida de PostgreSQL para «una sola principal por anuncio». No se usó `PRIMARY KEY ... WHERE`.

**Sobre el índice parcial en el datamodel:** Prisma Schema no lo declara (no se modela como `@@unique([classifiedId])`, que impondría unicidad sobre *todas* las imágenes). `prisma migrate diff` lo ignora, por lo que el datamodel y la base siguen sin drift pese a existir ese índice SQL.

## 2. Resultado de la aplicación

| Paso | Resultado |
|---|---|
| Respaldo previo | `$HOME/cardealer-cms-backups/cardealer_db-pre-p0-20261219-131232.dump` (TOC OK, 15 `TABLE DATA`) |
| Preflight antes de aplicar | 16 verificaciones en **0** hallazgos |
| `bunx prisma migrate status` (antes) | 3 migraciones encontradas, 1 pendiente |
| `bunx prisma migrate deploy` | `20261219140000_add_image_taxonomy_indexes` aplicada correctamente |
| `bunx prisma migrate status` (después) | «Database schema is up to date!» |
| `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code --script` | «This is an empty migration.» (sin drift) |
| `bunx prisma generate` | `EXIT=0`, Prisma Client v7.10.1 regenerado |
| Preflight después de aplicar | 16 verificaciones en **0** hallazgos |
| `bun run lint` | OK |
| `bun run build` | `EXIT=0` |

### Índices confirmados en PostgreSQL

| Tabla | Índice | Definición |
|---|---|---|
| `images` | `images_classified_id_idx` | btree (`classified_id`) |
| `images` | `images_one_main_per_classified_uidx` | **único** btree (`classified_id`) `WHERE (is_main = true)` |
| `models` | `models_make_id_idx` | btree (`make_id`) |
| `model_variants` | `model_variants_model_id_idx` | btree (`model_id`) |

## 3. Rollback

Prisma Migrate no genera rollback automático. Para revertir los índices hace falta una migración compensatoria posterior (nunca editar ni borrar una migración ya aplicada):

```sql
-- Migración compensatoria (solo si se decide revertir P0)
DROP INDEX IF EXISTS "images_one_main_per_classified_uidx";
DROP INDEX IF EXISTS "images_classified_id_idx";
DROP INDEX IF EXISTS "models_make_id_idx";
DROP INDEX IF EXISTS "model_variants_model_id_idx";
```

Sin `CASCADE`. Antes de escribir esa migración, retirar también los `@@index` del schema para no reintroducir drift.

## 4. Notas para el futuro

- `IF NOT EXISTS` evita errores por reejecución del mismo nombre, pero **no** comprueba que la definición preexistente sea la esperada; verificar `pg_indexes.indexdef` tras cualquier cambio manual.
- El índice parcial no impide anuncios **sin** imagen principal (solo prohíbe duplicados). La invariante «exactamente una principal» sigue garantizada por la lógica de aplicación (`classified.action.ts`), no por la base.
- El preflight debe repetirse en cada entorno antes de promover, porque el estado limpio de `cardealer_db` no garantiza el de otras copias.
