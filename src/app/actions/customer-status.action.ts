"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { LifecycleActorType, Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { updateCustomerStatusSchema } from "@/app/schemas/customer.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { prisma } from "@/lib/prisma";

export type CustomerStatusMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "ERROR";

export interface CustomerStatusActionState {
  success: boolean;
  message: CustomerStatusMessageCode;
}

async function getAuthorizedUserId(): Promise<string | null> {
  const session = await auth();

  if (
    typeof session?.user?.id !== "string" ||
    session.user.require2fa !== false
  ) {
    return null;
  }

  return session.user.id;
}

function fail(message: CustomerStatusMessageCode): CustomerStatusActionState {
  return { success: false, message };
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function revalidateCustomersPath(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
  }
}

/**
 * Actualiza el estado de un cliente desde el listado administrativo.
 * El cambio y su evento de auditoría se escriben en la misma transacción.
 */
export async function updateCustomerStatusAction(
  formData: FormData,
): Promise<CustomerStatusActionState> {
  const actorId = await getAuthorizedUserId();

  if (actorId === null) {
    return fail("UNAUTHORIZED");
  }

  const parsed = updateCustomerStatusSchema.safeParse({
    id: readNumber(formData.get("id")),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.customer.findUnique({
        where: { id: parsed.data.id },
        select: { status: true },
      });

      if (!current) {
        return { success: false, message: "NOT_FOUND" } as const;
      }

      if (current.status === parsed.data.status) {
        return { success: true, message: "SUCCESS" } as const;
      }

      await tx.customer.update({
        where: { id: parsed.data.id },
        data: { status: parsed.data.status },
        select: { id: true },
      });

      await tx.customerLifeCycle.create({
        data: {
          customerId: parsed.data.id,
          oldStatus: current.status,
          newStatus: parsed.data.status,
          actorType: LifecycleActorType.ADMIN,
          actorId,
          source: "MANUAL",
          correlationId: randomUUID(),
          changedAt: new Date(),
        },
      });

      return { success: true, message: "SUCCESS" } as const;
    });

    if (result.success) {
      revalidateCustomersPath();
    }

    return { success: result.success, message: result.message };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail("NOT_FOUND");
    }

    console.error("[customers] updateCustomerStatusAction failed", error);
    return fail("ERROR");
  }
}
