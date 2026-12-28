export const instant = false;

import { getTranslations, setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { connection } from "next/server";
import { ShieldCheck } from "lucide-react";
import { auth } from "@/auth";
import { OtpForm } from "@/components/auth/otp-form";
import { Button } from "@/components/ui/button";
import { isOtpDemoModeEnabled } from "@/lib/otp-demo";
import { Link, redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { routes } from "@/config/routes";

interface ChallengePageProps {
  params: Promise<{ locale: string }>;
}

export default async function ChallengePage({ params }: ChallengePageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const activeLocale: Locale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;

  // `auth()` inicializa el CSRF token con `crypto.getRandomValues()` y consulta
  // PostgreSQL (SCRAM): se marca la página como dinámica antes de leerla.
  await connection();

  const session = await auth();

  if (!session?.user) {
    redirect({ href: routes.signIn, locale: activeLocale });
    // `redirect` lanza NEXT_REDIRECT; este throw mantiene el narrowing de TS.
    throw new Error("[auth] Unreachable challenge redirect");
  }

  // Un usuario ya verificado no necesita volver al reto.
  if (session.user.require2fa === false) {
    redirect({ href: routes.admin.dashboard, locale: activeLocale });
  }

  const t = await getTranslations("Auth.challenge");

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-sm sm:p-8">
      <div className="flex size-16 items-center justify-center rounded-full border border-border bg-muted text-foreground">
        <ShieldCheck className="size-8" aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("description")}
        </p>
      </div>

      <p className="rounded-lg border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
        {t("hint")}
      </p>

      <OtpForm
        email={session.user.email ?? undefined}
        otpDemoEnabled={isOtpDemoModeEnabled()}
      />

      <Button
        variant="link"
        className="w-full"
        nativeButton={false}
        render={<Link href={routes.signIn} />}
      >
        {t("backToSignIn")}
      </Button>
    </div>
  );
}
