-- Baseline (0_init) generada desde prisma/schema/* el 2026-12-22.
-- Sustituye las 8 migraciones incrementales previas y poda `customer_lifecycle`.
-- Incluye los índices únicos parciales y CHECK que Prisma Schema no expresa.

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ClassifiedStatus" AS ENUM ('LIVE', 'DRAFT', 'SOLD');

-- CreateEnum
CREATE TYPE "CurrencyCode" AS ENUM ('USD');

-- CreateEnum
CREATE TYPE "OdoUnit" AS ENUM ('MILES', 'KILOMETERS');

-- CreateEnum
CREATE TYPE "BodyType" AS ENUM ('SEDAN', 'SUV', 'TRUCK', 'COUPE', 'CONVERTIBLE', 'HATCHBACK', 'WAGON', 'VAN', 'MINIVAN');

-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('GASOLINE', 'DIESEL', 'ELECTRIC', 'HYBRID', 'PLUG_IN_HYBRID');

-- CreateEnum
CREATE TYPE "Color" AS ENUM ('BLACK', 'WHITE', 'SILVER', 'GRAY', 'RED', 'BLUE', 'BROWN', 'GREEN', 'BEIGE', 'GOLD', 'YELLOW', 'ORANGE', 'PURPLE');

-- CreateEnum
CREATE TYPE "Transmission" AS ENUM ('AUTOMATIC', 'MANUAL');

-- CreateEnum
CREATE TYPE "Drivetrain" AS ENUM ('FWD', 'RWD', 'AWD', 'FOUR_WD');

-- CreateEnum
CREATE TYPE "CustomerStatus" AS ENUM ('INTERESTED', 'CONTACTED', 'PURCHASED', 'COLD');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING_OPT_IN', 'SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "LifecycleActorType" AS ENUM ('SYSTEM', 'ADMIN', 'CUSTOMER', 'MIGRATION');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN');

-- CreateTable
CREATE TABLE "classifieds" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "vin" TEXT,
    "title" TEXT,
    "description" TEXT,
    "year" INTEGER NOT NULL,
    "odo_reading" INTEGER NOT NULL DEFAULT 0,
    "doors" INTEGER NOT NULL DEFAULT 4,
    "seats" INTEGER NOT NULL DEFAULT 5,
    "price" INTEGER NOT NULL DEFAULT 0,
    "make_id" INTEGER NOT NULL,
    "model_id" INTEGER NOT NULL,
    "model_variant_id" INTEGER,
    "location_id" INTEGER,
    "drivetrain" "Drivetrain" NOT NULL DEFAULT 'FWD',
    "transmission" "Transmission" NOT NULL DEFAULT 'AUTOMATIC',
    "color" "Color" NOT NULL DEFAULT 'BLACK',
    "fuel_type" "FuelType" NOT NULL DEFAULT 'GASOLINE',
    "body_type" "BodyType" NOT NULL DEFAULT 'SEDAN',
    "odo_unit" "OdoUnit" NOT NULL DEFAULT 'MILES',
    "currency" "CurrencyCode" NOT NULL DEFAULT 'USD',
    "features" TEXT[],
    "status" "ClassifiedStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "classifieds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "normalized_email" TEXT,
    "phone" TEXT,
    "status" "CustomerStatus" NOT NULL DEFAULT 'INTERESTED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "images" (
    "id" SERIAL NOT NULL,
    "alt" TEXT NOT NULL,
    "src" TEXT NOT NULL,
    "classified_id" INTEGER NOT NULL,
    "blurhash" TEXT NOT NULL,
    "is_main" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "zip_code" TEXT,
    "country" TEXT NOT NULL DEFAULT 'US',
    "phones" JSONB NOT NULL DEFAULT '[]',
    "business_hours" TEXT,
    "email" TEXT,
    "timezone" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires" TIMESTAMPTZ(3) NOT NULL,
    "require_2fa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "makes" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "makes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "models" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "make_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_variants" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "model_id" INTEGER NOT NULL,
    "year_start" INTEGER NOT NULL,
    "year_end" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "model_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hash_password" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "location_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "classifieds_slug_key" ON "classifieds"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "classifieds_vin_key" ON "classifieds"("vin");

-- CreateIndex
CREATE INDEX "index_make_model" ON "classifieds"("make_id", "model_id");

-- CreateIndex
CREATE INDEX "index_status" ON "classifieds"("status");

-- CreateIndex
CREATE INDEX "index_price" ON "classifieds"("price");

-- CreateIndex
CREATE INDEX "classifieds_location_id_idx" ON "classifieds"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE INDEX "customers_status_idx" ON "customers"("status");

-- CreateIndex
CREATE INDEX "customers_created_at_idx" ON "customers"("created_at");

-- CreateIndex
CREATE INDEX "images_classified_id_idx" ON "images"("classified_id");

-- CreateIndex
CREATE UNIQUE INDEX "locations_slug_key" ON "locations"("slug");

-- CreateIndex
CREATE INDEX "locations_city_state_idx" ON "locations"("city", "state");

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
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE UNIQUE INDEX "makes_name_key" ON "makes"("name");

-- CreateIndex
CREATE INDEX "models_make_id_idx" ON "models"("make_id");

-- CreateIndex
CREATE UNIQUE INDEX "models_name_make_id_key" ON "models"("name", "make_id");

-- CreateIndex
CREATE INDEX "model_variants_model_id_idx" ON "model_variants"("model_id");

-- CreateIndex
CREATE UNIQUE INDEX "model_variants_name_model_id_key" ON "model_variants"("name", "model_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_location_id_idx" ON "users"("location_id");

-- AddForeignKey
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_make_id_fkey" FOREIGN KEY ("make_id") REFERENCES "makes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_model_variant_id_fkey" FOREIGN KEY ("model_variant_id") REFERENCES "model_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "images" ADD CONSTRAINT "images_classified_id_fkey" FOREIGN KEY ("classified_id") REFERENCES "classifieds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "models" ADD CONSTRAINT "models_make_id_fkey" FOREIGN KEY ("make_id") REFERENCES "makes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Índices únicos parciales (no expresables en Prisma Schema).
CREATE UNIQUE INDEX "customers_normalized_email_uidx"
    ON "customers" ("normalized_email")
    WHERE "normalized_email" IS NOT NULL;

CREATE UNIQUE INDEX "images_one_main_per_classified_uidx"
    ON "images" ("classified_id")
    WHERE "is_main" = true;

CREATE UNIQUE INDEX "reservations_active_customer_classified_uidx"
    ON "reservations" ("customer_id", "classified_id")
    WHERE "status" IN ('PENDING', 'CONFIRMED');

-- CHECK vigentes (el antiguo CHECK de `classifieds.views` ya no aplica).
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_price_non_negative_chk" CHECK ("price" >= 0);
ALTER TABLE "classifieds" ADD CONSTRAINT "classifieds_odo_reading_non_negative_chk" CHECK ("odo_reading" >= 0);
ALTER TABLE "customers" ADD CONSTRAINT "customers_normalized_email_matches_email_chk" CHECK ("normalized_email" IS NULL OR "normalized_email" = LOWER(BTRIM("email")));
ALTER TABLE "model_variants" ADD CONSTRAINT "model_variants_year_range_chk" CHECK ("year_end" IS NULL OR "year_start" IS NULL OR "year_end" >= "year_start");
ALTER TABLE "newsletter_subscriptions" ADD CONSTRAINT "newsletter_subscriptions_unsubscribed_after_subscribed_chk" CHECK ("unsubscribed_at" IS NULL OR "unsubscribed_at" >= "subscribed_at");
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_terms_accepted_true_chk" CHECK ("terms_accepted" = TRUE);
