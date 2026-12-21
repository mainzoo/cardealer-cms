"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  CustomerStatus,
  LifecycleActorType,
  Prisma,
  ReservationStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ratelimit } from "@/lib/redis-store";
import { normalizeEmail } from "@/lib/normalize-email";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import {
  reserveServerSchema,
  type ReservationActionState,
  type ReservationMessageCode,
  type ReserveServerInput,
} from "@/app/schemas/form.schema";

const MAX_TRANSACTION_ATTEMPTS = 3;

const validationMessageCodes = [
  "FIRST_NAME_REQUIRED",
  "LAST_NAME_REQUIRED",
  "INVALID_EMAIL",
  "INVALID_PHONE",
  "INVALID_DATE",
  "DATE_IN_PAST",
  "TERMS_REQUIRED",
] as const satisfies readonly ReservationMessageCode[];

function isValidationMessageCode(
  value: string | undefined,
): value is (typeof validationMessageCodes)[number] {
  return validationMessageCodes.some((code) => code === value);
}

function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  );
}

function readUniqueTarget(
  error: Prisma.PrismaClientKnownRequestError,
): string {
  const target = error.meta?.target;

  if (Array.isArray(target)) {
    return target.join(",");
  }

  return typeof target === "string" ? target : "";
}

/**
 * Targets de unicidad que representan el email del cliente.
 *
 * La comparación es por token exacto (no por subcadena) para que una futura
 * restricción única ajena, p. ej. `customers_tax_id_key`, nunca se traduzca
 * como conflicto de email.
 */
const EMAIL_UNIQUE_TARGETS: ReadonlySet<string> = new Set([
  "email",
  "normalized_email",
  "normalizedemail",
  "customers_email_key",
  "customers_normalized_email_uidx",
]);

/**
 * Traduce `P2002` sobre `email`/`normalized_email` a un código localizable.
 * Los detalles de Prisma (`meta`, mensaje) no salen de esta función.
 */
function knownCustomerConflict(
  error: unknown,
): ReservationMessageCode | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  if (error.code !== "P2002") {
    return null;
  }

  // Prisma puede reportar el campo del modelo (`normalizedEmail`), la columna
  // (`normalized_email`) o el nombre del índice. Se tokeniza y se exige
  // coincidencia exacta: target vacío o desconocido ⇒ `null` (fail-closed).
  const tokens = readUniqueTarget(error)
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter(Boolean);

  return tokens.some((token) => EMAIL_UNIQUE_TARGETS.has(token))
    ? "DUPLICATE_EMAIL"
    : null;
}

const getClientIp = async () => {
  const headerStore = await headers();
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerStore.get("x-real-ip") ??
    "127.0.0.1"
  );
};

/**
 * Revalida las vistas administrativas afectadas por una reserva nueva:
 * clientes (timeline), reservas y métricas del panel, en cada locale.
 */
function revalidateReservationSurfaces(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
    revalidatePath(getPathname({ href: routes.admin.dashboard, locale }));
  }
}

export async function createReservationAction(
  prevState: ReservationActionState,
  formData: FormData,
): Promise<ReservationActionState> {
  const rawData = {
    slug: formData.get("slug"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    bookingDate: formData.get("bookingDate"),
    terms: formData.get("terms"),
  };

  const parsed = reserveServerSchema.safeParse(rawData);

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      message: isValidationMessageCode(firstIssue?.message)
        ? firstIssue.message
        : "INVALID_INPUT",
    };
  }

  try {
    const { success: withinLimit } = await ratelimit.limit(
      `reserve:${await getClientIp()}`,
    );

    if (!withinLimit) {
      return { success: false, message: "RATE_LIMITED" };
    }
  } catch (error) {
    // Fail open: a Redis outage should not block reservations permanently.
    console.error("Reservation rate limit error:", error);
  }

  const data: ReserveServerInput = parsed.data;
  const trimmedEmail = data.email.trim();
  const normalizedEmail = normalizeEmail(trimmedEmail);
  const scheduledAt = new Date(data.bookingDate);
  const correlationId = randomUUID();
  const idempotencyKey = `reservation-${correlationId}`;
  const phone = data.phone ? data.phone : null;

  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          const classified = await tx.classified.findFirst({
            where: { slug: data.slug, status: "LIVE" },
            select: { id: true, locationId: true },
          });

          if (!classified) {
            return { success: false, message: "UNAVAILABLE" } as const;
          }

          const existingCustomer = await tx.customer.findFirst({
            where: {
              OR: [
                { normalizedEmail },
                {
                  email: {
                    equals: normalizedEmail,
                    mode: "insensitive",
                  },
                },
              ],
            },
            select: { id: true, status: true },
          });

          const customerWasCold =
            existingCustomer?.status === CustomerStatus.COLD;
          const customerIsPurchased =
            existingCustomer?.status === CustomerStatus.PURCHASED;
          let customerId: number;

          if (existingCustomer) {
            const customerUpdateData: Prisma.CustomerUpdateInput = {
              firstname: data.firstName,
              lastname: data.lastName,
              phone,
              normalizedEmail,
            };

            if (customerWasCold) {
              customerUpdateData.status = CustomerStatus.INTERESTED;
            }

            await tx.customer.update({
              where: { id: existingCustomer.id },
              data: customerUpdateData,
              select: { id: true },
            });

            customerId = existingCustomer.id;
          } else {
            const createdCustomer = await tx.customer.create({
              data: {
                firstname: data.firstName,
                lastname: data.lastName,
                email: trimmedEmail,
                normalizedEmail,
                phone,
              },
              select: { id: true },
            });

            customerId = createdCustomer.id;

            /*
             * Primer evento del cliente nuevo: estado inicial `INTERESTED`
             * (sin transición real) para que el timeline tenga un origen con la
             * misma correlación que la reserva. No se emite para clientes
             * existentes ni al reprogramar.
             */
            await tx.customerLifeCycle.create({
              data: {
                customerId,
                oldStatus: CustomerStatus.INTERESTED,
                newStatus: CustomerStatus.INTERESTED,
                actorType: LifecycleActorType.CUSTOMER,
                source: "RESERVATION",
                reason: "CREATED",
                correlationId,
              },
            });
          }

          if (customerWasCold) {
            await tx.customerLifeCycle.create({
              data: {
                customerId,
                oldStatus: CustomerStatus.COLD,
                newStatus: CustomerStatus.INTERESTED,
                actorType: LifecycleActorType.CUSTOMER,
                source: "RESERVATION",
                reason: "RESERVATION",
                correlationId,
              },
            });
          }

          const activeReservation = await tx.reservation.findFirst({
            where: {
              customerId,
              classifiedId: classified.id,
              status: {
                in: [
                  ReservationStatus.PENDING,
                  ReservationStatus.CONFIRMED,
                ],
              },
            },
            orderBy: { id: "asc" },
            select: {
              id: true,
              status: true,
              scheduledAt: true,
            },
          });

          if (activeReservation) {
            const updateData: Prisma.ReservationUncheckedUpdateInput = {
              scheduledAt,
              termsAccepted: true,
            };

            if (classified.locationId !== null) {
              updateData.locationId = classified.locationId;
            }

            await tx.reservation.update({
              where: { id: activeReservation.id },
              data: updateData,
              select: { id: true },
            });

            await tx.reservationLifeCycle.create({
              data: {
                reservationId: activeReservation.id,
                oldStatus: activeReservation.status,
                newStatus: activeReservation.status,
                oldScheduledAt: activeReservation.scheduledAt,
                newScheduledAt: scheduledAt,
                actorType: LifecycleActorType.CUSTOMER,
                reason: "RESCHEDULED",
                correlationId,
              },
            });

            return { success: true, message: "RESCHEDULED" } as const;
          }

          const createData: Prisma.ReservationUncheckedCreateInput = {
            customerId,
            classifiedId: classified.id,
            scheduledAt,
            status: ReservationStatus.PENDING,
            termsAccepted: true,
            idempotencyKey,
          };

          if (classified.locationId !== null) {
            createData.locationId = classified.locationId;
          }

          const reservation = await tx.reservation.create({
            data: createData,
            select: { id: true },
          });

          await tx.reservationLifeCycle.create({
            data: {
              reservationId: reservation.id,
              oldStatus: null,
              newStatus: ReservationStatus.PENDING,
              oldScheduledAt: null,
              newScheduledAt: scheduledAt,
              actorType: LifecycleActorType.CUSTOMER,
              reason: "CREATED",
              correlationId,
            },
          });

          /*
           * Cliente recurrente: un cliente ya comprado que abre una reserva
           * nueva deja constancia en su timeline. El estado no cambia, así que
           * el evento es `PURCHASED → PURCHASED` con un motivo específico y la
           * misma correlación que el evento de la reserva. Al reprogramar no se
           * duplica: esa rama retorna antes.
           */
          if (customerIsPurchased) {
            await tx.customerLifeCycle.create({
              data: {
                customerId,
                oldStatus: CustomerStatus.PURCHASED,
                newStatus: CustomerStatus.PURCHASED,
                actorType: LifecycleActorType.CUSTOMER,
                source: "RESERVATION",
                reason: "REPEAT_RESERVATION",
                correlationId,
              },
            });
          }

          return { success: true, message: "SUCCESS" } as const;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      if (result.success && result.message === "SUCCESS") {
        revalidateReservationSurfaces();
      }

      return { success: result.success, message: result.message };
    } catch (error) {
      if (
        isRetryableTransactionError(error) &&
        attempt < MAX_TRANSACTION_ATTEMPTS
      ) {
        continue;
      }

      const conflict = knownCustomerConflict(error);

      if (conflict !== null) {
        return { success: false, message: conflict };
      }

      console.error("Reservation error:", error);
      return { success: false, message: "ERROR" };
    }
  }

  return { success: false, message: "ERROR" };
}
