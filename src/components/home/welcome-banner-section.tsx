import React from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getTranslations } from "next-intl/server";

export async function WelcomeBannerSection() {
  const t = await getTranslations("Hero");

  return (
    <section className="relative w-full overflow-hidden bg-linear-to-b from-background via-brand-primary-lighter/25 to-brand-secondary-lighter/20 dark:from-background dark:via-brand-primary-dark/15 dark:to-brand-secondary-dark/15 py-16 md:py-24 px-4 sm:px-6 lg:px-8 border-b border-border/40">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-1/4 top-0 -mt-12 h-72 w-72 rounded-full bg-linear-to-br from-brand-primary/15 via-brand-primary/10 to-brand-secondary/15 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex flex-col items-center text-center max-w-4xl gap-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand-secondary-dark/30 bg-brand-secondary-lighter/50 px-3.5 py-1 text-xs font-semibold text-brand-secondary-dark dark:border-brand-secondary/40 dark:bg-brand-secondary/15 dark:text-brand-secondary">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{t("badge")}</span>
        </div>

        <h1 className="max-w-3xl text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground">
          {t("title")}
        </h1>

        <p className="max-w-xl text-base sm:text-lg text-muted-foreground">
          {t("subtitle")}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <Button
            size="lg"
            className="bg-brand-primary text-brand-dark font-semibold hover:bg-brand-primary-light shadow-md shadow-brand-primary/20"
            render={<Link href={routes.inventory} />}
          >
            {t("browseInventory")} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-brand-primary-dark/50 bg-transparent text-brand-primary-dark hover:bg-brand-primary-lighter/40 dark:border-brand-primary/50 dark:bg-transparent dark:text-brand-primary dark:hover:bg-brand-primary/15"
            render={<Link href={routes.favourites} />}
          >
            {t("viewFavourites")}
          </Button>
        </div>
      </div>
    </section>
  );
}