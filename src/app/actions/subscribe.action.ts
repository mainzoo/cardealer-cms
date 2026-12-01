"use server";

import { prisma } from "@/lib/prisma";
import {
  SubscribeSchema,
  type SubscribeMessageCode,
} from "@/app/schemas/subscribe.schema";
import { CustomerStatus } from "@prisma/client";

const validationMessageCodes = [
  "FIRST_NAME_REQUIRED",
  "LAST_NAME_REQUIRED",
  "INVALID_EMAIL",
] as const satisfies readonly SubscribeMessageCode[];

function isValidationMessageCode(
  value: string | undefined
): value is (typeof validationMessageCodes)[number] {
  return validationMessageCodes.some((code) => code === value);
}

export interface SubscribeActionState {
  success: boolean;
  message: SubscribeMessageCode | "";
}

export async function subscribeAction(
  prevState: SubscribeActionState,
  formData: FormData
): Promise<SubscribeActionState> {
  const rawData = {
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
  };

  const parsed = SubscribeSchema.safeParse(rawData);

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      message: isValidationMessageCode(firstIssue?.message)
        ? firstIssue.message
        : "INVALID_INPUT",
    };
  }

  const { firstName, lastName, email } = parsed.data;

  try {
    const existing = await prisma.customer.findUnique({
      where: { email },
    });

    if (existing) {
      await prisma.customer.update({
        where: { email },
        data: {
          firstname: firstName,
          lastname: lastName,
          // Se omite 'status' para no sobrescribir un estado más avanzado (ej. PURCHASED)
        },
      });
    } else {
      await prisma.customer.create({
        data: {
          firstname: firstName,
          lastname: lastName,
          email,
          status: CustomerStatus.INTERESTED,
          termsAccepted: true,
        },
      });
    }

    return {
      success: true,
      message: existing ? "ALREADY_SUBSCRIBED" : "SUCCESS",
    };
  } catch (error) {
    console.error("Newsletter subscription error:", error);
    return {
      success: false,
      message: "ERROR",
    };
  }
}
