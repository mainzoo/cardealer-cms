-- Fase RBAC (add-only): rol de usuario para el panel administrativo.
-- No elimina ni reescribe filas: solo crea el enum y añade la columna con
-- default, por lo que los usuarios existentes quedan como ADMIN.

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'ADMIN';
