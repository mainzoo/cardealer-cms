"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { updateCustomerProfileSchema } from "@/app/schemas/customer.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { isCustomerEmailConflict } from "@/lib/customers/customer-email-conflict";
import { normalizeEmail } from "@/lib/normalize-email";
import { prisma } from "@/lib/prisma";

export type CustomerProfileMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "DUPLICATE_EMAIL"
  | "ERROR";

export interface CustomerProfileActionState {
  success: boolean;
  message: CustomerProfileMessageCode;
}

function fail(
  message: CustomerProfileMessageCode,
): CustomerProfileActionState {
  return { success: false, message };
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function revalidateCustomerProfilePaths(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
  }
}

/**
 * Edita exclusivamente los datos de contacto del cliente.
 *
 * No toca `status`, reservas ni `reservation_lifecycle`. El email se normaliza
 * con `normalizeEmail` y la unicidad se comprueba excluyendo al propio cliente;
 * una carrera se resuelve con el detector de `P2002` de email.
 */
export async function updateCustomerProfileAction(
  formData: FormData,
): Promise<CustomerProfileActionState> {
  const authorization = await getAuthorization();

  if (
    authorization.status === "UNAUTHENTICATED" ||
    authorization.status === "PENDING_2FA"
  ) {
    return fail("UNAUTHORIZED");
  }

  if (authorization.status === "FORBIDDEN") {
    return fail("FORBIDDEN");
  }

  const parsed = updateCustomerProfileSchema.safeParse({
    id: readNumber(formData.get("id")),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const { id, firstName, lastName, email, phone } = parsed.data;
  const trimmedEmail = email.trim();
  const normalizedEmail = normalizeEmail(trimmedEmail);
  const normalizedPhone = phone && phone.trim() !== "" ? phone : null;

  try {
    const conflict = await prisma.customer.findFirst({
      where: {
        id: { not: id },
        OR: [
          { normalizedEmail },
          {
            email: {
              equals: trimmedEmail,
              mode: "insensitive",
            },
          },
        ],
      },
      select: { id: true },
    });

    if (conflict) {
      return fail("DUPLICATE_EMAIL");
    }

    await prisma.customer.update({
      where: { id },
      data: {
        firstname: firstName,
        lastname: lastName,
        email: trimmedEmail,
        normalizedEmail,
        phone: normalizedPhone,
      },
      select: { id: true },
    });

    revalidateCustomerProfilePaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail("NOT_FOUND");
    }

    if (isCustomerEmailConflict(error)) {
      return fail("DUPLICATE_EMAIL");
    }

    console.error("[customers] updateCustomerProfileAction failed", error);
    return fail("ERROR");
  }
}
