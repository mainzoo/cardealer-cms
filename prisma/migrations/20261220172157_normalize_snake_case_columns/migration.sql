-- Corte 4D: normaliza a snake_case las 7 columnas físicas camelCase restantes.
-- Solo RENAME COLUMN: no cambia tipos, datos, constraints ni nombres de
-- propiedad Prisma. Los contratos de aplicación (Zod, formularios, seeds,
-- sesión/auth) se conservan mediante `@map` en prisma/schema/*.

-- AlterTable
ALTER TABLE "classifieds" RENAME COLUMN "fuelType" TO "fuel_type";
ALTER TABLE "classifieds" RENAME COLUMN "bodyType" TO "body_type";
ALTER TABLE "classifieds" RENAME COLUMN "odoUnit" TO "odo_unit";

-- AlterTable
ALTER TABLE "model_variants" RENAME COLUMN "yearStart" TO "year_start";
ALTER TABLE "model_variants" RENAME COLUMN "yearEnd" TO "year_end";

-- AlterTable
ALTER TABLE "users" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "users" RENAME COLUMN "updatedAt" TO "updated_at";

-- AlterTable
ALTER TABLE "sessions" RENAME COLUMN "userId" TO "user_id";
ALTER TABLE "sessions" RENAME CONSTRAINT "sessions_userId_fkey" TO "sessions_user_id_fkey";
