import { z } from "zod";

export const subscribeMessageCodes = [
  "SUBSCRIBED",
  "ALREADY_SUBSCRIBED",
  "RESUBSCRIBED",
  "INVALID_EMAIL",
  "FIRST_NAME_REQUIRED",
  "LAST_NAME_REQUIRED",
  "INVALID_INPUT",
  "ERROR",
] as const;

export type SubscribeMessageCode = (typeof subscribeMessageCodes)[number];

export function normalizeSubscriptionEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const SubscribeSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, { message: "FIRST_NAME_REQUIRED" }),
  lastName: z
    .string()
    .trim()
    .min(1, { message: "LAST_NAME_REQUIRED" }),
  email: z.string().trim().email({ message: "INVALID_EMAIL" }),
});

export type SubscribeInput = z.infer<typeof SubscribeSchema>;
