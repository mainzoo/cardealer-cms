export const instant = false;

import { getTranslations, setRequestLocale } from "next-intl/server";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";

interface ChallengePageProps {
  params: Promise<{ locale: string }>;
}

export default async function ChallengePage({ params }: ChallengePageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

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

      <Button
        className="w-full"
        nativeButton={false}
        render={<Link href={routes.signIn} />}
      >
        {t("backToSignIn")}
      </Button>
    </div>
  );
}
