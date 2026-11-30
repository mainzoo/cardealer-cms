import React from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export function WelcomeBannerSection() {
  return (
    <section className="relative w-full overflow-hidden bg-gradient-to-b from-background via-card/50 to-primary/5 dark:from-background dark:via-card/30 dark:to-primary/10 py-16 md:py-24 px-4 sm:px-6 lg:px-8 border-b border-border/40">
      <div className="absolute right-1/4 top-0 -mt-12 h-64 w-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
      
      <div className="relative z-10 mx-auto flex flex-col items-center text-center max-w-4xl gap-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Welcome to CarDealer CMS</span>
        </div>

        <h1 className="max-w-3xl text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground">
          Find the Right Car for Your Everyday Drive
        </h1>

        <p className="max-w-xl text-base sm:text-lg text-muted-foreground">
          Browse reliable, inspected vehicles at transparent prices. Compare specs, save your favourites, and connect with our team in minutes.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <Button size="lg" render={<Link href={routes.inventory} />}>
            Browse Inventory <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button size="lg" variant="outline" render={<Link href={routes.favourites} />}>
            View Favourites
          </Button>
        </div>
      </div>
    </section>
  );
}


