export const instant = false;

import React, { Suspense } from "react";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { auth } from "@/auth";
import { AdminShell } from "@/components/admin/layout/admin-shell";
import { redirect } from "@/i18n/navigation";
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

  return (
    <AdminShell userEmail={session.user.email ?? undefined}>
      {children}
    </AdminShell>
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
