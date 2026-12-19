-- DropForeignKey
ALTER TABLE "customers" DROP CONSTRAINT "customers_classified_id_fkey";

-- DropForeignKey
ALTER TABLE "customers" DROP CONSTRAINT "customers_location_id_fkey";

-- DropIndex
DROP INDEX "customers_location_id_idx";

-- AlterTable
ALTER TABLE "customers" DROP COLUMN "booking_date",
DROP COLUMN "classified_id",
DROP COLUMN "location_id",
DROP COLUMN "terms_accepted";
