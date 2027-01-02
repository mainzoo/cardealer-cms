export const instant = false;

import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { ShieldAlert } from "lucide-react";
import { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link, redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

interface AccessDeniedPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AccessDeniedPage({
  params,
}: AccessDeniedPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const activeLocale: Locale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;

  // `auth()` consulta PostgreSQL y usa valores inestables para el prerender.
  await connection();

  const session = await auth();

  if (!session?.user) {
    redirect({ href: routes.signIn, locale: activeLocale });
    throw new Error("[auth] Unreachable access denied redirect");
  }

  if (session.user.require2fa !== false) {
    redirect({ href: routes.challenge, locale: activeLocale });
  }

  // Un administrador no necesita esta página: se le devuelve al panel.
  if (session.user.role === UserRole.ADMIN) {
    redirect({ href: routes.admin.dashboard, locale: activeLocale });
  }

  const t = await getTranslations("Admin.accessDenied");

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-sm sm:p-8">
      <div className="flex size-16 items-center justify-center rounded-full border border-destructive/40 bg-destructive/10 text-destructive">
        <ShieldAlert className="size-8" aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("message")}
        </p>
      </div>

      <Button
        variant="link"
        className="w-full"
        nativeButton={false}
        render={<Link href={routes.home} />}
      >
        {t("returnToDashboard")}
      </Button>
    </div>
  );
}
