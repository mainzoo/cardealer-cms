import type { ReservationStatus } from "@prisma/client";
import { z } from "zod";

/** Estados de reserva admitidos por el panel administrativo. */
export const reservationStatusValues = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const satisfies readonly ReservationStatus[];

const reservationReasonSchema = z.string().trim().max(500).optional();

export const updateReservationStatusSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(reservationStatusValues),
  reason: reservationReasonSchema,
});

/**
 * `datetime-local` produce `YYYY-MM-DDTHH:mm` sin zona horaria. El panel
 * interpreta ese valor como UTC: el almacenamiento es `TIMESTAMPTZ(3)` en UTC
 * y la presentación por zona se delega a `locations.timezone` / cliente.
 */
const localDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function parseUtcLocalDateTime(value: string): Date | null {
  if (!localDateTimePattern.test(value)) return null;

  const parsed = new Date(`${value}:00.000Z`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const rescheduleReservationSchema = z.object({
  id: z.number().int().positive(),
  scheduledAt: z
    .string()
    .refine((value) => parseUtcLocalDateTime(value) !== null, {
      message: "INVALID_DATE",
    }),
  reason: reservationReasonSchema,
});

export type ReservationStatusInput = z.infer<
  typeof updateReservationStatusSchema
>;
export type RescheduleReservationInput = z.infer<
  typeof rescheduleReservationSchema
>;
