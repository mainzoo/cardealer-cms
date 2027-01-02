"use server";

import { signOut } from "@/auth";
import { routes } from "@/config/routes";
import { redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

function resolveLocale(value: FormDataEntryValue | null): Locale {
  return typeof value === "string" && routing.locales.includes(value as Locale)
    ? (value as Locale)
    : routing.defaultLocale;
}

/**
 * Cierra la sesión híbrida (cookie + `Session` en PostgreSQL) y redirige a la
 * home localizada.
 *
 * `redirect` lanza `NEXT_REDIRECT`, por lo que se ejecuta **fuera** del
 * `try/catch`: capturarlo dentro impediría la redirección.
 */
export async function signOutAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(formData.get("locale"));

  try {
    // `redirect: false` evita que Auth.js redirija por su cuenta; el borrado de
    // la fila en `sessions` lo hace `events.signOut` de `auth.config.ts`.
    await signOut({ redirect: false });
  } catch (error) {
    console.error("[auth] signOutAction failed", error);
  }

  redirect({ href: routes.home, locale });
}
