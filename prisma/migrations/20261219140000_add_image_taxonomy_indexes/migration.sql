-- Fase 1 (P0) — índices aditivos.
-- La migración únicamente crea índices: no elimina filas, no vacía tablas y no
-- reescribe columnas ni datos existentes.
--
-- El índice parcial es la única forma correcta en PostgreSQL de exigir como
-- máximo una imagen principal por anuncio: no es una PRIMARY KEY con WHERE.

-- Índice de lectura y soporte de la FK `images.classified_id`.
CREATE INDEX IF NOT EXISTS "images_classified_id_idx"
    ON "images" ("classified_id");

-- Índices de soporte de FK en taxonomía.
CREATE INDEX IF NOT EXISTS "models_make_id_idx"
    ON "models" ("make_id");

CREATE INDEX IF NOT EXISTS "model_variants_model_id_idx"
    ON "model_variants" ("model_id");

-- Como máximo una imagen con `is_main = true` por `classified_id`.
CREATE UNIQUE INDEX IF NOT EXISTS "images_one_main_per_classified_uidx"
    ON "images" ("classified_id")
    WHERE "is_main" = true;
