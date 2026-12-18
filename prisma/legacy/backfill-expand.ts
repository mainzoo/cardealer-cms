/**
 * HISTORICAL BACKFILL — EXPAND phase only.
 *
 * This script populated the EXPAND-era `customers.normalized_email` value and
 * migrated legacy reservation data from `customers`. It is retained for audit
 * and reference only and is NOT executable after the CONTRACT migration, which
 * removes the legacy `booking_date`, `classified_id`, `location_id` and
 * `terms_accepted` columns from `customers`.
 *
 * Do not run this script against a CONTRACT-applied database.
 */
import "dotenv/config";

import { prisma } from "../../src/lib/prisma";

const LEGACY_PREFIX = "legacy-customer-";

interface CollisionRow {
  normalized_email: string;
  customer_count: number;
  customer_ids: number[];
}

interface CountRow {
  count: number;
}

interface SchemaCheckRow {
  normalized_email_column: boolean;
  reservations_table: string | null;
  reservation_lifecycle_table: string | null;
}

function assertNoCollisions(collisions: CollisionRow[]): void {
  if (collisions.length === 0) return;

  console.error(
    `Backfill abortado: ${collisions.length} emails normalizados duplicados en customers.`,
  );

  for (const collision of collisions) {
    console.error(
      `- ${JSON.stringify(collision.normalized_email)} (${collision.customer_count}): ids [${collision.customer_ids.join(", ")}]`,
    );
  }

  throw new Error(
    "Resuelve las colisiones de LOWER(BTRIM(email)) antes de ejecutar el backfill.",
  );
}

async function assertExpandedSchema(): Promise<void> {
  const rows = await prisma.$queryRaw<SchemaCheckRow[]>`
    SELECT
      EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'customers'
          AND column_name = 'normalized_email'
      ) AS normalized_email_column,
      to_regclass('public.reservations')::text AS reservations_table,
      to_regclass('public.reservation_lifecycle')::text
        AS reservation_lifecycle_table
  `;

  const schema = rows[0];

  if (
    !schema?.normalized_email_column ||
    !schema.reservations_table ||
    !schema.reservation_lifecycle_table
  ) {
    throw new Error(
      "El esquema EXPAND no está aplicado. Ejecuta la migración antes del backfill.",
    );
  }
}

async function main(): Promise<void> {
  await assertExpandedSchema();

  const collisions = await prisma.$queryRaw<CollisionRow[]>`
    SELECT
      LOWER(BTRIM("email")) AS normalized_email,
      COUNT(*)::int AS customer_count,
      ARRAY_AGG("id" ORDER BY "id") AS customer_ids
    FROM "customers"
    GROUP BY LOWER(BTRIM("email"))
    HAVING COUNT(*) > 1
    ORDER BY normalized_email
  `;

  assertNoCollisions(collisions);

  const invalidConsentRows = await prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::int AS count
    FROM "customers"
    WHERE "classified_id" IS NOT NULL
      AND "booking_date" IS NOT NULL
      AND "terms_accepted" IS DISTINCT FROM TRUE
  `;

  const invalidConsentCount = invalidConsentRows[0]?.count ?? 0;

  if (invalidConsentCount > 0) {
    console.error(
      `Backfill abortado: ${invalidConsentCount} clientes legacy con reserva no tienen terms_accepted = TRUE.`,
    );
    throw new Error(
      "Revisa el consentimiento antes de migrar; reservations exige terms_accepted = TRUE.",
    );
  }

  const summary = await prisma.$transaction(async (tx) => {
    const customersUpdated = await tx.$executeRaw`
      UPDATE "customers"
      SET "normalized_email" = LOWER(BTRIM("email"))
      WHERE "normalized_email" IS NULL
    `;

    const candidateRows = await tx.$queryRaw<CountRow[]>`
      SELECT COUNT(*)::int AS count
      FROM "customers"
      WHERE "classified_id" IS NOT NULL
        AND "booking_date" IS NOT NULL
    `;

    const legacyReservationCandidates = candidateRows[0]?.count ?? 0;

    const reservationsCreated = await tx.$executeRaw`
      INSERT INTO "reservations" (
        "customer_id",
        "classified_id",
        "location_id",
        "scheduled_at",
        "status",
        "terms_accepted",
        "idempotency_key",
        "created_at",
        "updated_at"
      )
      SELECT
        c."id",
        c."classified_id",
        COALESCE(c."location_id", cl."location_id"),
        c."booking_date" AT TIME ZONE 'UTC',
        CAST('PENDING' AS "ReservationStatus"),
        c."terms_accepted",
        'legacy-customer-' || c."id",
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM "customers" c
      LEFT JOIN "classifieds" cl ON cl."id" = c."classified_id"
      WHERE c."classified_id" IS NOT NULL
        AND c."booking_date" IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM "reservations" r
          WHERE r."idempotency_key" = 'legacy-customer-' || c."id"
        )
      ON CONFLICT DO NOTHING
    `;

    const lifecycleInserted = await tx.$executeRaw`
      INSERT INTO "reservation_lifecycle" (
        "reservation_id",
        "old_status",
        "new_status",
        "old_scheduled_at",
        "new_scheduled_at",
        "actor_type",
        "actor_id",
        "reason",
        "correlation_id",
        "changed_at"
      )
      SELECT
        r."id",
        NULL,
        r."status",
        NULL,
        r."scheduled_at",
        CAST('MIGRATION' AS "LifecycleActorType"),
        NULL,
        'Legacy customer reservation backfill',
        'legacy-backfill-' || r."idempotency_key",
        CURRENT_TIMESTAMP
      FROM "reservations" r
      WHERE r."idempotency_key" LIKE ${`${LEGACY_PREFIX}%`}
        AND NOT EXISTS (
          SELECT 1
          FROM "reservation_lifecycle" rl
          WHERE rl."reservation_id" = r."id"
        )
    `;

    return {
      customersUpdated,
      legacyReservationCandidates,
      reservationsCreated,
      reservationsSkipped: Math.max(
        0,
        legacyReservationCandidates - reservationsCreated,
      ),
      lifecycleInserted,
    };
  });

  console.log("Backfill EXPAND completado.");
  console.log(
    `- Clientes con normalized_email actualizado: ${summary.customersUpdated}`,
  );
  console.log(
    `- Candidatos legacy con datos de reserva: ${summary.legacyReservationCandidates}`,
  );
  console.log(`- Reservas creadas: ${summary.reservationsCreated}`);
  console.log(
    `- Reservas omitidas (ya migradas o en conflicto): ${summary.reservationsSkipped}`,
  );
  console.log(
    `- Eventos de historial insertados: ${summary.lifecycleInserted}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
