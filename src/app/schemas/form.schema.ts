import { z } from "zod";
import { customerSchema } from "./customer.schema";

export const bookingDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { message: "INVALID_DATE" })
  .refine((value) => Number.isFinite(new Date(value).getTime()), {
    message: "INVALID_DATE",
  })
  .refine((value) => new Date(value).getTime() > Date.now(), {
    message: "DATE_IN_PAST",
  });

export const reserveFormSchema = customerSchema.extend({
  bookingDate: bookingDateSchema,
});

export const reserveServerSchema = reserveFormSchema.extend({
  slug: z
    .string()
    .trim()
    .min(1, { message: "INVALID_INPUT" })
    .max(200, { message: "INVALID_INPUT" }),
  terms: z.literal("true", { message: "TERMS_REQUIRED" }),
});

export const reservationMessageCodes = [
  "SUCCESS",
  "RESCHEDULED",
  "UNAVAILABLE",
  "RATE_LIMITED",
  "FIRST_NAME_REQUIRED",
  "LAST_NAME_REQUIRED",
  "INVALID_EMAIL",
  "INVALID_PHONE",
  "INVALID_DATE",
  "DATE_IN_PAST",
  "TERMS_REQUIRED",
  "INVALID_INPUT",
  "DUPLICATE_EMAIL",
  "CUSTOMER_INACTIVE",
  "ERROR",
] as const;

export type ReservationMessageCode = (typeof reservationMessageCodes)[number];

export interface ReservationActionState {
  success: boolean;
  message: ReservationMessageCode | "";
}

export type ReserveFormInput = z.infer<typeof reserveFormSchema>;
export type ReserveServerInput = z.infer<typeof reserveServerSchema>;
