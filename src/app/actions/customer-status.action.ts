"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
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

async function isAuthorized(): Promise<boolean> {
  const session = await auth();

  return (
    typeof session?.user?.id === "string" &&
    session.user.require2fa === false
  );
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
 * No escribe `CustomerLifeCycle`: la auditoría queda fuera de esta fase.
 */
export async function updateCustomerStatusAction(
  formData: FormData,
): Promise<CustomerStatusActionState> {
  if (!(await isAuthorized())) {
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
    await prisma.customer.update({
      where: { id: parsed.data.id },
      data: { status: parsed.data.status },
      select: { id: true },
    });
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

  revalidateCustomersPath();

  return { success: true, message: "SUCCESS" };
}
