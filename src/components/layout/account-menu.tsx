import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { LayoutDashboard, LogIn, ShieldCheck } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";
import { SignOutForm } from "@/components/auth/sign-out-form";

/**
 * Acceso de cuenta del header público.
 *
 * Es un componente de servidor: `auth()` lee la cookie de sesión y resuelve el
 * estado real desde PostgreSQL, así que `require2fa` siempre está al día.
 * Debe renderizarse dentro de un `<Suspense>` por `cacheComponents: true`.
 */
export async function AccountMenu() {
  // `auth()` inicializa el CSRF token de Auth.js con `crypto.getRandomValues()`
  // y consulta PostgreSQL (pg usa lo mismo para SCRAM). Ambos son valores
  // "inestables" para el prerender, así que el componente se marca como
  // dinámico antes de leer la sesión: mismo patrón que `CounterWrapper`.
  await connection();

  const session = await auth();
  const t = await getTranslations("Auth.account");

  if (!session?.user) {
    return (
      <Link
        href={routes.signIn}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-navbar-foreground transition-colors hover:bg-navbar-hover"
      >
        <LogIn className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">{t("signIn")}</span>
        <span className="sr-only sm:hidden">{t("signIn")}</span>
      </Link>
    );
  }

  if (session.user.require2fa !== false) {
    return (
      <Link
        href={routes.challenge}
        className="inline-flex items-center gap-1.5 rounded-lg border border-navbar-border px-2.5 py-1.5 text-sm font-semibold text-navbar-foreground transition-colors hover:bg-navbar-hover"
        aria-label={t("completeVerification")}
      >
        <ShieldCheck className="size-4" aria-hidden="true" />
        <span className="hidden lg:inline">{t("completeVerification")}</span>
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <Link
        href={routes.admin.dashboard}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-navbar-foreground transition-colors hover:bg-navbar-hover"
        aria-label={t("adminPanel")}
      >
        <LayoutDashboard className="size-4" aria-hidden="true" />
        <span className="hidden lg:inline">{t("adminPanel")}</span>
      </Link>
      <span className="hidden max-w-40 truncate text-xs text-navbar-foreground/60 xl:inline">
        {session.user.email}
      </span>
      <SignOutForm />
    </div>
  );
}

/** Placeholder estático para el boundary de `Suspense` (mismas dimensiones). */
export function AccountMenuFallback() {
  return (
    <div
      aria-hidden="true"
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-navbar-border text-navbar-foreground/50"
    >
      <LogIn className="size-4" />
    </div>
  );
}
