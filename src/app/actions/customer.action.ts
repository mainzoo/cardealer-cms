"use server";

import { headers } from "next/headers";
import { CustomerStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ratelimit } from "@/lib/redis-store";
import {
  reserveServerSchema,
  type ReservationActionState,
  type ReservationMessageCode,
  type ReserveServerInput,
} from "@/app/schemas/form.schema";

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

const getClientIp = async () => {
  const headerStore = await headers();
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerStore.get("x-real-ip") ??
    "127.0.0.1"
  );
};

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

  try {
    const result = await prisma.$transaction(async (tx) => {
      const classified = await tx.classified.findFirst({
        where: { slug: data.slug, status: "LIVE" },
        select: { id: true, locationId: true },
      });

      if (!classified) {
        return { success: false, message: "UNAVAILABLE" } as const;
      }

      await tx.customer.upsert({
        where: { email: data.email },
        update: {
          firstname: data.firstName,
          lastname: data.lastName,
          phone: data.phone ? data.phone : null,
          bookingDate: new Date(data.bookingDate),
          termsAccepted: true,
          classifiedId: classified.id,
          locationId: classified.locationId,
        },
        create: {
          firstname: data.firstName,
          lastname: data.lastName,
          email: data.email,
          phone: data.phone ? data.phone : null,
          bookingDate: new Date(data.bookingDate),
          termsAccepted: true,
          classifiedId: classified.id,
          locationId: classified.locationId,
          status: CustomerStatus.INTERESTED,
        },
      });

      return { success: true, message: "SUCCESS" } as const;
    });

    return { success: result.success, message: result.message };
  } catch (error) {
    console.error("Reservation error:", error);
    return { success: false, message: "ERROR" };
  }
}
