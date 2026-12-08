import React from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getTranslations } from "next-intl/server";
import heroBg from "../../../public/images/hero-bg.png";

export async function WelcomeBannerSection() {
  const t = await getTranslations("Hero");

  return (
    <section className="relative w-full overflow-hidden bg-linear-to-b from-background via-mv-cyan-lighter/25 to-mv-pink-lighter/20 dark:from-background dark:via-mv-cyan-dark/15 dark:to-mv-pink-dark/15 py-16 md:py-24 px-4 sm:px-6 lg:px-8 border-b border-border/40">
      <Image
        src={heroBg}
        alt={t("imageAlt")}
        fill
        preload
        placeholder="blur"
        sizes="100vw"
        className="pointer-events-none select-none z-0 object-contain object-right-bottom opacity-25 mix-blend-multiply dark:opacity-30 dark:mix-blend-screen [mask-image:radial-gradient(ellipse_at_bottom_right,black_0%,black_35%,transparent_68%)]"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-1/4 top-0 -mt-12 h-72 w-72 rounded-full bg-linear-to-br from-mv-cyan/15 via-mv-cyan/10 to-mv-pink/15 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex flex-col items-center text-center max-w-4xl gap-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-mv-pink-dark/30 bg-mv-pink-lighter/50 px-3.5 py-1 text-xs font-semibold text-mv-pink-dark dark:border-mv-pink/40 dark:bg-mv-pink/15 dark:text-mv-pink">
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
            className="bg-mv-cyan text-mv-black font-semibold hover:bg-mv-cyan-light shadow-md shadow-mv-cyan/20"
            render={<Link href={routes.inventory} />}
          >
            {t("browseInventory")} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-mv-cyan-dark/50 bg-transparent text-mv-cyan-dark hover:bg-mv-cyan-lighter/40 dark:border-mv-cyan/50 dark:bg-transparent dark:text-mv-cyan dark:hover:bg-mv-cyan/15"
            render={<Link href={routes.favourites} />}
          >
            {t("viewFavourites")}
          </Button>
        </div>
      </div>
    </section>
  );
}


