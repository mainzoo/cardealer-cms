"use server";

import { Prisma, SubscriptionStatus } from "@prisma/client";
import { getLocale } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/normalize-email";
import {
  SubscribeSchema,
  type SubscribeMessageCode,
} from "@/app/schemas/subscribe.schema";

const SUBSCRIPTION_SOURCE = "footer";

const validationMessageCodes = [
  "FIRST_NAME_REQUIRED",
  "LAST_NAME_REQUIRED",
  "INVALID_EMAIL",
] as const satisfies readonly SubscribeMessageCode[];

function isValidationMessageCode(
  value: string | undefined,
): value is (typeof validationMessageCodes)[number] {
  return validationMessageCodes.some((code) => code === value);
}

async function resolveLocale(): Promise<string | null> {
  try {
    return await getLocale();
  } catch {
    return null;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export interface SubscribeActionState {
  success: boolean;
  message: SubscribeMessageCode | "";
}

export async function subscribeAction(
  prevState: SubscribeActionState,
  formData: FormData,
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

  const trimmedEmail = parsed.data.email.trim();
  const normalizedEmail = normalizeEmail(trimmedEmail);
  const now = new Date();
  const locale = await resolveLocale();

  try {
    return await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: {
          OR: [
            { normalizedEmail },
            { email: { equals: normalizedEmail, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });

      const existing = await tx.newsletterSubscription.findUnique({
        where: { normalizedEmail },
        select: {
          id: true,
          status: true,
          customerId: true,
        },
      });

      if (!existing) {
        await tx.newsletterSubscription.create({
          data: {
            email: trimmedEmail,
            normalizedEmail,
            customerId: customer?.id ?? null,
            status: SubscriptionStatus.SUBSCRIBED,
            source: SUBSCRIPTION_SOURCE,
            ...(locale === null ? {} : { locale }),
            subscribedAt: now,
            unsubscribedAt: null,
          },
        });

        return { success: true, message: "SUBSCRIBED" } as const;
      }

      if (existing.status === SubscriptionStatus.SUBSCRIBED) {
        if (existing.customerId === null && customer !== null) {
          await tx.newsletterSubscription.update({
            where: { id: existing.id },
            data: { customerId: customer.id },
          });
        }

        return { success: true, message: "ALREADY_SUBSCRIBED" } as const;
      }

      const wasInactive =
        existing.status === SubscriptionStatus.UNSUBSCRIBED ||
        existing.status === SubscriptionStatus.BOUNCED;

      const updateData: Prisma.NewsletterSubscriptionUncheckedUpdateInput = {
        email: trimmedEmail,
        status: SubscriptionStatus.SUBSCRIBED,
        source: SUBSCRIPTION_SOURCE,
        subscribedAt: now,
        unsubscribedAt: null,
      };

      if (locale !== null) {
        updateData.locale = locale;
      }

      if (existing.customerId === null && customer !== null) {
        updateData.customerId = customer.id;
      }

      await tx.newsletterSubscription.update({
        where: { id: existing.id },
        data: updateData,
      });

      return {
        success: true,
        message: wasInactive ? "RESUBSCRIBED" : "SUBSCRIBED",
      } as const;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.newsletterSubscription.findUnique({
        where: { normalizedEmail },
        select: { id: true },
      });

      if (existing) {
        return { success: true, message: "ALREADY_SUBSCRIBED" };
      }
    }

    console.error("Newsletter subscription error:", error);
    return {
      success: false,
      message: "ERROR",
    };
  }
}
