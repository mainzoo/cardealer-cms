"use server";

import { revalidatePath } from "next/cache";
import { themePresetSchema } from "@/app/schemas/theme-preset.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { saveThemePreset } from "@/lib/theme-preset.server";

export type ThemePresetMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "ERROR";

export interface ThemePresetActionState {
  success: boolean;
  message: ThemePresetMessageCode;
}

function fail(message: ThemePresetMessageCode): ThemePresetActionState {
  return { success: false, message };
}

/**
 * Revalida las rutas visibles afectadas por el preset y el layout raíz, que
 * emite `data-theme-preset` en `<html>`.
 */
function revalidateThemePresetPaths(): void {
  revalidatePath("/", "layout");

  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.home, locale }));
    revalidatePath(getPathname({ href: routes.inventory, locale }));
    revalidatePath(getPathname({ href: routes.admin.settings, locale }));
    revalidatePath(
      getPathname({ href: routes.admin.settingsAppearance, locale }),
    );
  }
}

export async function updateThemePresetAction(
  formData: FormData,
): Promise<ThemePresetActionState> {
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

  const parsed = themePresetSchema.safeParse(formData.get("preset"));
  if (!parsed.success) return fail("INVALID_INPUT");

  try {
    await saveThemePreset(parsed.data);
    revalidateThemePresetPaths();

    return { success: true, message: "SUCCESS" };
  } catch (error) {
    console.error("[theme-preset] updateThemePresetAction failed", error);
    return fail("ERROR");
  }
}
