"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import {
  createLocationSchema,
  updateLocationSchema,
  updateLocationStatusSchema,
  type CreateLocationInput,
} from "@/app/schemas/location.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";

export type LocationMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "DUPLICATE_SLUG"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ERROR";

export interface LocationActionState {
  success: boolean;
  message: LocationMessageCode;
}

function fail(message: LocationMessageCode): LocationActionState {
  return { success: false, message };
}

async function readAuthorizationFailure(): Promise<
  "UNAUTHORIZED" | "FORBIDDEN" | null
> {
  const authorization = await getAuthorization();

  if (authorization.status === "AUTHENTICATED") {
    return null;
  }

  return authorization.status === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED";
}

function readText(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function readNullableNumber(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;

  return Number(value);
}

function readPhones(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string" || value.trim() === "") return [];

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizePhones(
  phones: NonNullable<CreateLocationInput["phones"]>,
): NonNullable<CreateLocationInput["phones"]> {
  if (phones.length === 0) return [];

  const primaryIndex = phones.findIndex((phone) => phone.isPrimary);
  const selectedPrimary = primaryIndex >= 0 ? primaryIndex : 0;

  return phones.map((phone, index) => ({
    ...phone,
    isPrimary: index === selectedPrimary,
  }));
}

function readUniqueTargets(
  error: Prisma.PrismaClientKnownRequestError,
): string[] {
  const targets: string[] = [];
  const meta = error.meta as Record<string, unknown> | undefined;
  const target = meta?.target;

  if (Array.isArray(target)) targets.push(target.join(","));
  else if (typeof target === "string") targets.push(target);

  const driverAdapterError = meta?.driverAdapterError as
    | { cause?: { constraint?: { index?: unknown } } }
    | undefined;
  const index = driverAdapterError?.cause?.constraint?.index;

  if (typeof index === "string") targets.push(index);

  targets.push(error.message);
  return targets;
}

function isSlugConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;

  const slugTargets = new Set(["slug", "locations_slug_key"]);

  return readUniqueTargets(error).some((value) =>
    value
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter(Boolean)
      .some((token) => slugTargets.has(token)),
  );
}

function revalidateLocationPaths(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.settings, locale }));
    revalidatePath(
      getPathname({ href: routes.admin.settingsLocations, locale }),
    );
    revalidatePath(getPathname({ href: routes.admin.classifieds, locale }));
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
    revalidatePath(getPathname({ href: routes.home, locale }));
    revalidatePath(getPathname({ href: routes.inventory, locale }));
  }
}

function buildLocationData(data: CreateLocationInput) {
  return {
    name: data.name,
    slug: data.slug,
    address: data.address,
    city: data.city,
    state: data.state,
    zipCode: data.zipCode === "" ? null : data.zipCode,
    country: data.country,
    phones: normalizePhones(data.phones),
    businessHours: data.businessHours === "" ? null : data.businessHours,
    email: data.email === "" ? null : data.email,
    timezone: data.timezone === "" ? null : data.timezone,
    latitude: data.latitude,
    longitude: data.longitude,
  };
}

function readLocationForm(formData: FormData) {
  return {
    name: readText(formData.get("name")),
    slug: readText(formData.get("slug")),
    address: readText(formData.get("address")),
    city: readText(formData.get("city")),
    state: readText(formData.get("state")),
    zipCode: readText(formData.get("zipCode")),
    country: readText(formData.get("country")),
    phones: readPhones(formData.get("phones")),
    businessHours: readText(formData.get("businessHours")),
    email: readText(formData.get("email")),
    timezone: readText(formData.get("timezone")),
    latitude: readNullableNumber(formData.get("latitude")),
    longitude: readNullableNumber(formData.get("longitude")),
  };
}

export async function createLocationAction(
  formData: FormData,
): Promise<LocationActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = createLocationSchema.safeParse(readLocationForm(formData));
  if (!parsed.success) return fail("INVALID_INPUT");

  try {
    await prisma.location.create({
      data: {
        ...buildLocationData(parsed.data),
        isActive: true,
      },
      select: { id: true },
    });

    revalidateLocationPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isSlugConflict(error)) return fail("DUPLICATE_SLUG");

    console.error("[locations] createLocationAction failed", error);
    return fail("ERROR");
  }
}

export async function updateLocationAction(
  formData: FormData,
): Promise<LocationActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = updateLocationSchema.safeParse({
    id: readNumber(formData.get("id")),
    ...readLocationForm(formData),
  });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id, ...fields } = parsed.data;

  try {
    const conflict = await prisma.location.findFirst({
      where: { slug: fields.slug, id: { not: id } },
      select: { id: true },
    });

    if (conflict) return fail("DUPLICATE_SLUG");

    await prisma.location.update({
      where: { id },
      data: buildLocationData(fields),
      select: { id: true },
    });

    revalidateLocationPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return fail("NOT_FOUND");
    }

    if (isSlugConflict(error)) return fail("DUPLICATE_SLUG");

    console.error("[locations] updateLocationAction failed", error);
    return fail("ERROR");
  }
}

export async function updateLocationStatusAction(
  formData: FormData,
): Promise<LocationActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const rawActive = readText(formData.get("isActive"));
  const parsed = updateLocationStatusSchema.safeParse({
    id: readNumber(formData.get("id")),
    isActive: rawActive === "true" ? true : rawActive === "false" ? false : null,
  });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id, isActive } = parsed.data;

  try {
    const updated = await prisma.location.updateMany({
      where: { id, isActive: !isActive },
      data: { isActive },
    });

    if (updated.count !== 1) {
      const exists = await prisma.location.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!exists) return fail("NOT_FOUND");
    }

    revalidateLocationPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    console.error("[locations] updateLocationStatusAction failed", error);
    return fail("ERROR");
  }
}
