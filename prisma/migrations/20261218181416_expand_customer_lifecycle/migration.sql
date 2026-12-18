-- CreateEnum
CREATE TYPE "LifecycleActorType" AS ENUM ('SYSTEM', 'ADMIN', 'CUSTOMER', 'MIGRATION');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING_OPT_IN', 'SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- DropForeignKey
ALTER TABLE "customers" DROP CONSTRAINT "customers_classified_id_fkey";

-- DropIndex
DROP INDEX "customer_lifecycle_customer_id_old_status_new_status_key";

-- AlterTable
ALTER TABLE "customer_lifecycle" ADD COLUMN     "actor_id" TEXT,
ADD COLUMN     "actor_type" "LifecycleActorType" NOT NULL DEFAULT 'SYSTEM',
ADD COLUMN     "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "correlation_id" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "source" TEXT;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "normalized_email" TEXT;

-- AlterTable
ALTER TABLE "locations" ADD COLUMN     "timezone" TEXT;

-- CreateTable
CREATE TABLE "newsletter_subscriptions" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "normalized_email" TEXT NOT NULL,
    "customer_id" INTEGER,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING_OPT_IN',
    "source" TEXT,
    "locale" TEXT,
    "policy_version" TEXT,
    "subscribed_at" TIMESTAMPTZ(3),
    "unsubscribed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "newsletter_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "classified_id" INTEGER NOT NULL,
    "location_id" INTEGER,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'PENDING',
    "terms_accepted" BOOLEAN NOT NULL DEFAULT false,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_lifecycle" (
    "id" SERIAL NOT NULL,
    "reservation_id" INTEGER NOT NULL,
    "old_status" "ReservationStatus",
    "new_status" "ReservationStatus" NOT NULL,
    "old_scheduled_at" TIMESTAMPTZ(3),
    "new_scheduled_at" TIMESTAMPTZ(3),
    "actor_type" "LifecycleActorType" NOT NULL DEFAULT 'SYSTEM',
    "actor_id" TEXT,
    "reason" TEXT,
    "correlation_id" TEXT,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_lifecycle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscriptions_normalized_email_key" ON "newsletter_subscriptions"("normalized_email");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscriptions_customer_id_key" ON "newsletter_subscriptions"("customer_id");

-- CreateIndex
CREATE INDEX "newsletter_subscriptions_status_idx" ON "newsletter_subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_idempotency_key_key" ON "reservations"("idempotency_key");

-- CreateIndex
CREATE INDEX "reservations_customer_id_classified_id_status_idx" ON "reservations"("customer_id", "classified_id", "status");

-- CreateIndex
CREATE INDEX "reservations_classified_id_status_idx" ON "reservations"("classified_id", "status");

-- CreateIndex
CREATE INDEX "reservations_location_id_idx" ON "reservations"("location_id");

-- CreateIndex
CREATE INDEX "reservations_scheduled_at_idx" ON "reservations"("scheduled_at");

-- CreateIndex
CREATE INDEX "reservation_lifecycle_reservation_id_changed_at_idx" ON "reservation_lifecycle"("reservation_id", "changed_at");

-- CreateIndex
CREATE INDEX "reservation_lifecycle_correlation_id_idx" ON "reservation_lifecycle"("correlation_id");

-- CreateIndex
CREATE INDEX "customer_lifecycle_customer_id_changed_at_idx" ON "customer_lifecycle"("customer_id", "changed_at");

-- CreateIndex
CREATE INDEX "customer_lifecycle_correlation_id_idx" ON "customer_lifecycle"("correlation_id");

-- CreateIndex
CREATE INDEX "customers_status_idx" ON "customers"("status");

-- CreateIndex
CREATE INDEX "customers_created_at_idx" ON "customers"("created_at");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_classified_id_fkey" FOREIGN KEY ("classified_id") REFERENCES "classifieds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newsletter_subscriptions" ADD CONSTRAINT "newsletter_subscriptions_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_classified_id_fkey" FOREIGN KEY ("classified_id") REFERENCES "classifieds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_lifecycle" ADD CONSTRAINT "reservation_lifecycle_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Partial unique index: at most one active reservation per customer/classified pair.
-- Active states are PENDING and CONFIRMED; COMPLETED, CANCELLED and NO_SHOW are historical.
CREATE UNIQUE INDEX IF NOT EXISTS "reservations_active_customer_classified_uidx"
    ON "reservations" ("customer_id", "classified_id")
    WHERE "status" IN ('PENDING', 'CONFIRMED');

-- CHECK constraints (idempotent when the migration is repaired/re-run manually).
DO $$ BEGIN
    ALTER TABLE "customers"
        ADD CONSTRAINT "customers_normalized_email_matches_email_chk"
        CHECK ("normalized_email" IS NULL OR "normalized_email" = LOWER(BTRIM("email")));
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "newsletter_subscriptions"
        ADD CONSTRAINT "newsletter_subscriptions_unsubscribed_after_subscribed_chk"
        CHECK ("unsubscribed_at" IS NULL OR "unsubscribed_at" >= "subscribed_at");
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "reservations"
        ADD CONSTRAINT "reservations_terms_accepted_true_chk"
        CHECK ("terms_accepted" = TRUE);
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "classifieds"
        ADD CONSTRAINT "classifieds_price_non_negative_chk"
        CHECK ("price" >= 0);
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "classifieds"
        ADD CONSTRAINT "classifieds_odo_reading_non_negative_chk"
        CHECK ("odo_reading" >= 0);
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "classifieds"
        ADD CONSTRAINT "classifieds_views_non_negative_chk"
        CHECK ("views" >= 0);
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "model_variants"
        ADD CONSTRAINT "model_variants_year_range_chk"
        CHECK ("yearEnd" IS NULL OR "yearStart" IS NULL OR "yearEnd" >= "yearStart");
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
