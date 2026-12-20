-- Corte 4A (add-only): unicidad de la forma canónica del email del cliente.
-- Índice parcial porque `normalized_email` es nullable: las filas sin normalizar
-- no deben colisionar entre sí y la aplicación solo escribe el valor canónico.
-- No elimina, fusiona ni reescribe filas.
CREATE UNIQUE INDEX IF NOT EXISTS "customers_normalized_email_uidx"
    ON "customers" ("normalized_email")
    WHERE "normalized_email" IS NOT NULL;
