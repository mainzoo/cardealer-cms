-- Replaces the CRM lifecycle enum with the agenda-only ACTIVE/INACTIVE enum.
-- Prisma applies each migration file inside a transaction on PostgreSQL.
--
-- Data mapping (explicit, no blind ELSE):
--   INTERESTED -> ACTIVE
--   CONTACTED  -> ACTIVE
--   PURCHASED  -> ACTIVE (the sale is evidenced by COMPLETED reservations and SOLD classifieds)
--   COLD       -> INACTIVE
--
-- An unknown source label would produce NULL and fail the NOT NULL constraint,
-- aborting the migration instead of silently deactivating customers.

CREATE TYPE "CustomerStatus_new" AS ENUM ('ACTIVE', 'INACTIVE');

ALTER TABLE "customers" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "customers"
    ALTER COLUMN "status" TYPE "CustomerStatus_new"
    USING (
        CASE "status"::text
            WHEN 'INTERESTED' THEN 'ACTIVE'
            WHEN 'CONTACTED' THEN 'ACTIVE'
            WHEN 'PURCHASED' THEN 'ACTIVE'
            WHEN 'COLD' THEN 'INACTIVE'
        END
    )::"CustomerStatus_new";

DROP TYPE "CustomerStatus";

ALTER TYPE "CustomerStatus_new" RENAME TO "CustomerStatus";

ALTER TABLE "customers" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

ALTER TABLE "customers" ALTER COLUMN "status" SET NOT NULL;