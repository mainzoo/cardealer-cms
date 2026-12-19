-- ============================================================================
-- CarDealer CMS — Fase 0: preflight de solo lectura antes de la migración P0
-- ============================================================================
-- USO:
--   psql "$DATABASE_URL_SIN_QUERY_PARAMS" -v ON_ERROR_STOP=1 -P pager=off \
--        -f docs/db-hygiene-p0/preflight.sql
--
-- NOTAS:
--   * Todo el script corre dentro de `BEGIN TRANSACTION READ ONLY` + `ROLLBACK`:
--     no puede escribir, aunque una consulta estuviera mal escrita.
--   * `psql` y `pg_dump` no aceptan el parámetro `?schema=public` del
--     DATABASE_URL de Prisma; hay que quitarlo antes de usarlos.
--   * Las columnas camelCase creadas por Prisma (`"yearStart"`, `"yearEnd"`)
--     van entre comillas dobles; las `@map` son snake_case.
--   * Los nombres normalizados se comparan con `lower(btrim(...))` para
--     detectar colisiones por caja y espacios exteriores.
--   * Un hallazgo = filas devueltas. Cero filas = criterio superado.
-- ============================================================================

BEGIN TRANSACTION READ ONLY;

-- ---------------------------------------------------------------------------
-- 0. Resumen ejecutivo: una fila por verificación con el número de hallazgos.
-- ---------------------------------------------------------------------------
SELECT 'customers.email_collisions' AS check, count(*) AS finding_rows
FROM (SELECT lower(btrim(email)) FROM customers GROUP BY 1 HAVING count(*) > 1) s
UNION ALL
SELECT 'customers.normalized_email_collisions', count(*)
FROM (
    SELECT lower(btrim(normalized_email))
    FROM customers
    WHERE normalized_email IS NOT NULL
    GROUP BY 1
    HAVING count(*) > 1
) s
UNION ALL
SELECT 'customers.normalized_email_null', count(*)
FROM customers
WHERE normalized_email IS NULL
UNION ALL
SELECT 'customers.normalized_email_mismatch', count(*)
FROM customers
WHERE normalized_email IS NOT NULL
  AND normalized_email IS DISTINCT FROM lower(btrim(email))
UNION ALL
SELECT 'newsletter_subscriptions.normalized_email_collisions', count(*)
FROM (
    SELECT lower(btrim(normalized_email))
    FROM newsletter_subscriptions
    GROUP BY 1
    HAVING count(*) > 1
) s
UNION ALL
SELECT 'newsletter_subscriptions.email_collisions', count(*)
FROM (SELECT lower(btrim(email)) FROM newsletter_subscriptions GROUP BY 1 HAVING count(*) > 1) s
UNION ALL
SELECT 'classifieds.slug_duplicates', count(*)
FROM (SELECT slug FROM classifieds GROUP BY 1 HAVING count(*) > 1) s
UNION ALL
SELECT 'classifieds.vin_duplicates', count(*)
FROM (SELECT vin FROM classifieds WHERE vin IS NOT NULL GROUP BY 1 HAVING count(*) > 1) s
UNION ALL
SELECT 'classifieds.negative_numbers', count(*)
FROM classifieds
WHERE price < 0 OR odo_reading < 0 OR views < 0
UNION ALL
SELECT 'images.multi_main', count(*)
FROM (SELECT classified_id FROM images WHERE is_main GROUP BY 1 HAVING count(*) > 1) s
UNION ALL
SELECT 'images.classified_without_main', count(*)
FROM (
    SELECT c.id
    FROM classifieds c
    JOIN images i ON i.classified_id = c.id
    GROUP BY c.id
    HAVING count(*) FILTER (WHERE i.is_main) = 0
) s
UNION ALL
SELECT 'reservations.confirmed_without_terms', count(*)
FROM reservations
WHERE status = 'CONFIRMED' AND terms_accepted = false
UNION ALL
SELECT 'newsletter_subscriptions.subscribed_without_date', count(*)
FROM newsletter_subscriptions
WHERE status = 'SUBSCRIBED' AND subscribed_at IS NULL
UNION ALL
SELECT 'model_variants.invalid_year_range', count(*)
FROM model_variants
WHERE "yearEnd" < "yearStart"
UNION ALL
SELECT 'models.duplicate_name_per_make', count(*)
FROM (SELECT name, make_id FROM models GROUP BY 1, 2 HAVING count(*) > 1) s
UNION ALL
SELECT 'model_variants.duplicate_name_per_model', count(*)
FROM (SELECT name, model_id FROM model_variants GROUP BY 1, 2 HAVING count(*) > 1) s;

-- ---------------------------------------------------------------------------
-- 1. customers: caja/espacios y `normalized_email`
-- ---------------------------------------------------------------------------

-- 1.1 Colisiones al normalizar `email`.
SELECT lower(btrim(email))        AS email_normalizado,
       count(*)                   AS cantidad,
       array_agg(id ORDER BY id)  AS customer_ids
FROM customers
GROUP BY lower(btrim(email))
HAVING count(*) > 1
ORDER BY email_normalizado;

-- 1.2 Estado de `normalized_email`: nulos, valores no normalizados y colisiones.
SELECT count(*) FILTER (WHERE normalized_email IS NULL)                           AS nulos,
       count(*) FILTER (WHERE normalized_email IS NOT NULL
                          AND normalized_email <> lower(btrim(normalized_email))) AS no_normalizados,
       count(*)                                                                   AS total
FROM customers;

SELECT lower(btrim(normalized_email)) AS email_normalizado,
       count(*)                      AS cantidad,
       array_agg(id ORDER BY id)     AS customer_ids
FROM customers
WHERE normalized_email IS NOT NULL
GROUP BY lower(btrim(normalized_email))
HAVING count(*) > 1
ORDER BY email_normalizado;

-- 1.3 Inconsistencia entre `email` y `normalized_email` (debe cumplir el CHECK).
SELECT id, email, normalized_email, lower(btrim(email)) AS valor_esperado
FROM customers
WHERE normalized_email IS NOT NULL
  AND normalized_email IS DISTINCT FROM lower(btrim(email))
ORDER BY id;

-- ---------------------------------------------------------------------------
-- 2. newsletter_subscriptions: caja/espacios en `email` y `normalized_email`
-- ---------------------------------------------------------------------------
SELECT lower(btrim(normalized_email)) AS email_normalizado,
       count(*)                      AS cantidad,
       array_agg(id ORDER BY id)     AS subscription_ids
FROM newsletter_subscriptions
GROUP BY lower(btrim(normalized_email))
HAVING count(*) > 1
ORDER BY email_normalizado;

SELECT lower(btrim(email))        AS email_normalizado,
       count(*)                   AS cantidad,
       array_agg(id ORDER BY id)  AS subscription_ids
FROM newsletter_subscriptions
GROUP BY lower(btrim(email))
HAVING count(*) > 1
ORDER BY email_normalizado;

-- ---------------------------------------------------------------------------
-- 3. classifieds: `slug` y `vin` únicos
-- ---------------------------------------------------------------------------
SELECT slug, count(*) AS cantidad, array_agg(id ORDER BY id) AS classified_ids
FROM classifieds
GROUP BY slug
HAVING count(*) > 1
ORDER BY slug;

SELECT vin, count(*) AS cantidad, array_agg(id ORDER BY id) AS classified_ids
FROM classifieds
WHERE vin IS NOT NULL
GROUP BY vin
HAVING count(*) > 1
ORDER BY vin;

-- ---------------------------------------------------------------------------
-- 4. classifieds: valores numéricos inválidos
-- ---------------------------------------------------------------------------
SELECT id, slug, price, odo_reading, views
FROM classifieds
WHERE price < 0 OR odo_reading < 0 OR views < 0
ORDER BY id;


-- ---------------------------------------------------------------------------
-- 5. images: principales duplicadas o ausentes por anuncio
-- ---------------------------------------------------------------------------

-- 5.1 BLOQUEANTE para `CREATE UNIQUE INDEX ... ON images(classified_id)
--     WHERE is_main = true`: más de una principal por anuncio.
SELECT classified_id,
       count(*)                  AS main_image_count,
       array_agg(id ORDER BY id) AS image_ids
FROM images
WHERE is_main = true
GROUP BY classified_id
HAVING count(*) > 1
ORDER BY classified_id;

-- 5.2 Anuncios con imágenes pero sin ninguna principal (no bloquea el índice,
--     pero deja `orderBy isMain desc` sin criterio estable).
SELECT c.id AS classified_id, c.slug, count(i.id) AS image_count
FROM classifieds c
JOIN images i ON i.classified_id = c.id
GROUP BY c.id, c.slug
HAVING count(*) FILTER (WHERE i.is_main) = 0
ORDER BY c.id;

-- 5.3 Anuncios sin imágenes: no afectan al índice parcial, informativo.
SELECT count(*) AS classifieds_without_images
FROM classifieds c
WHERE NOT EXISTS (SELECT 1 FROM images i WHERE i.classified_id = c.id);

-- ---------------------------------------------------------------------------
-- 6. Inconsistencias cruzadas
-- ---------------------------------------------------------------------------
SELECT id, status, terms_accepted
FROM reservations
WHERE terms_accepted = false AND status = 'CONFIRMED'
ORDER BY id;

SELECT id, email, normalized_email, status, subscribed_at
FROM newsletter_subscriptions
WHERE status = 'SUBSCRIBED' AND subscribed_at IS NULL
ORDER BY id;

-- ---------------------------------------------------------------------------
-- 7. Taxonomía: pares únicos de `models` / `model_variants` y rango de años
-- ---------------------------------------------------------------------------
SELECT name, make_id, count(*) AS cantidad, array_agg(id ORDER BY id) AS model_ids
FROM models
GROUP BY name, make_id
HAVING count(*) > 1
ORDER BY make_id, name;

SELECT name, model_id, count(*) AS cantidad, array_agg(id ORDER BY id) AS variant_ids
FROM model_variants
GROUP BY name, model_id
HAVING count(*) > 1
ORDER BY model_id, name;

SELECT id, model_id, name, "yearStart", "yearEnd"
FROM model_variants
WHERE "yearEnd" < "yearStart"
ORDER BY id;

-- ---------------------------------------------------------------------------
-- 8. Inventario de índices y constraints relevantes para la revisión P0
-- ---------------------------------------------------------------------------
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('customers', 'newsletter_subscriptions', 'classifieds',
                    'images', 'locations', 'models', 'model_variants', 'reservations')
ORDER BY tablename, indexname;

SELECT conrelid::regclass AS tabla,
       conname,
       pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND contype IN ('c', 'u')
ORDER BY 1, 2;

ROLLBACK;

