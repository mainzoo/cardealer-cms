import type { ComponentType } from "react";
import { ShieldCheck, Sparkles, Zap } from "lucide-react";
import { getTranslations } from "next-intl/server";

type FeatureAccent = "cyan" | "pink";

const accentClasses: Record<FeatureAccent, string> = {
  cyan: "bg-brand-primary-lighter/50 text-brand-primary-dark dark:bg-brand-primary-dark/25 dark:text-brand-primary",
  pink: "bg-brand-secondary-lighter/60 text-brand-secondary-dark dark:bg-brand-secondary/15 dark:text-brand-secondary",
};

const features: {
  key: string;
  icon: ComponentType<{ className?: string }>;
  accent: FeatureAccent;
}[] = [
  { key: "quality", icon: ShieldCheck, accent: "cyan" },
  { key: "ai", icon: Zap, accent: "pink" },
  { key: "process", icon: Sparkles, accent: "cyan" },
];

export async function FeaturesSection() {
  const t = await getTranslations("Features");

  return (
    <section
      aria-label={t("ariaLabel")}
      className="grid grid-cols-1 gap-6 md:grid-cols-3"
    >
      {features.map(({ key, icon: Icon, accent }) => (
        <div
          key={key}
          className="flex flex-col gap-3 rounded-2xl border border-inventory-border bg-inventory p-6 text-inventory-foreground shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-brand-primary hover:shadow-lg hover:shadow-brand-primary/15 dark:hover:border-brand-secondary dark:hover:shadow-brand-secondary/15"
        >
          <div
            className={`inline-flex size-12 items-center justify-center rounded-xl border border-inventory-border ${accentClasses[accent]}`}
          >
            <Icon className="size-6" />
          </div>
          <h3 className="text-lg font-bold text-inventory-foreground">
            {t(`items.${key}.title`)}
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t(`items.${key}.description`)}
          </p>
        </div>
      ))}
    </section>
  );
}
