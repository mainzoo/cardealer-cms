export const instant = false;

import React, { Suspense } from "react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { auth } from "@/auth";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Link, redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { routes } from "@/config/routes";

interface AdminLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

function AdminShellSkeleton() {
  return <div aria-hidden="true" className="min-h-screen bg-background" />;
}

/**
 * Guarda centralizada de `/admin/*`: exige sesión activa y reto 2FA superado.
 *
 * Se renderiza dentro del `<Suspense>` de `AdminLayout` porque `auth()` lee la
 * cookie de sesión y, con `cacheComponents: true`, esa lectura no puede formar
 * parte del shell estático.
 */
async function AdminGuard({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  // Igual que en `AccountMenu`: la lectura de sesión usa `crypto.getRandomValues()`
  // (CSRF de Auth.js) y `pg` (SCRAM), así que se fuerza el render en request.
  await connection();

  const session = await auth();

  if (!session?.user) {
    redirect({ href: routes.signIn, locale });
    // `redirect` lanza NEXT_REDIRECT; este throw mantiene el narrowing de TS.
    throw new Error("[auth] Unreachable admin guard redirect");
  }

  if (session.user.require2fa !== false) {
    redirect({ href: routes.challenge, locale });
  }

  const t = await getTranslations("Auth.account");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-screen-2xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href={routes.admin.dashboard}
              className="text-lg font-bold tracking-tight text-foreground"
            >
              CarDealer CMS
            </Link>
            <Link
              href={routes.home}
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("backToSite")}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline">
              {session.user.email}
            </span>
            <SignOutForm />
          </div>
        </div>
      </header>

      <main className="w-full flex-1">{children}</main>
    </div>
  );
}

export default async function AdminLayout({
  children,
  params,
}: AdminLayoutProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const activeLocale: Locale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;

  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminGuard locale={activeLocale}>{children}</AdminGuard>
    </Suspense>
  );
}
