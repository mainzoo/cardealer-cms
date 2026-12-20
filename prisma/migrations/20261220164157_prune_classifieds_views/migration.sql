-- Corte 4C: poda de analítica ficticia.
-- `classifieds.views` era un contador desnormalizado sin instrumentación real
-- (solo lo generaba el seed y lo mostraba el panel). `page_views` no tenía
-- lecturas ni escrituras en la aplicación. No renombra columnas ni toca índices.

-- CHECK que dependía de la columna; se elimina explícitamente antes del DROP.
ALTER TABLE "classifieds" DROP CONSTRAINT IF EXISTS "classifieds_views_non_negative_chk";

-- AlterTable
ALTER TABLE "classifieds" DROP COLUMN "views";

-- DropTable
DROP TABLE "page_views";
