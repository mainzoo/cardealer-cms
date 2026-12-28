"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateThemePresetAction,
  type ThemePresetActionState,
} from "@/app/actions/theme-preset.action";
import {
  THEME_PRESET_VALUES,
  type ThemePreset,
} from "@/app/schemas/theme-preset.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

const PRESET_SWATCHES: Record<ThemePreset, readonly string[]> = {
  grayscale: ["bg-neutral-300", "bg-neutral-500", "bg-neutral-900"],
  "miami-vice": [
    "bg-brand-primary",
    "bg-brand-secondary",
    "bg-brand-dark",
  ],
};

interface ThemePresetControlProps {
  current: ThemePreset;
}

export function ThemePresetControl({ current }: ThemePresetControlProps) {
  const t = useTranslations("Admin.settings.appearance");
  const router = useRouter();
  const [selected, setSelected] = useState<ThemePreset>(current);
  const [feedback, setFeedback] = useState<ThemePresetActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const applyPreset = (preset: ThemePreset) => {
    if (isPending || preset === selected) return;

    setFeedback(null);

    const formData = new FormData();
    formData.append("preset", preset);

    startTransition(async () => {
      const result = await updateThemePresetAction(formData);
      setFeedback(result);

      if (result.success) {
        setSelected(preset);
        // Refleja el cambio al instante; el servidor ya lo persistió y revalidó.
        document.documentElement.dataset.themePreset = preset;
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <fieldset
        disabled={isPending}
        className="grid gap-3 sm:grid-cols-2"
        aria-describedby="theme-preset-hint"
      >
        <legend className="sr-only">{t("choose")}</legend>

        {THEME_PRESET_VALUES.map((preset) => {
          const isActive = selected === preset;

          return (
            <Button
              key={preset}
              type="button"
              variant={isActive ? "admin-selected" : "admin-outline"}
              aria-pressed={isActive}
              disabled={isPending}
              onClick={() => applyPreset(preset)}
              className="h-auto w-full flex-col items-start gap-2 px-4 py-3 text-left whitespace-normal"
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  {t(`presets.${preset}.name`)}
                </span>
                {isActive && <Badge variant="admin">{t("active")}</Badge>}
              </span>
              <span className="text-xs leading-relaxed font-normal opacity-90">
                {t(`presets.${preset}.description`)}
              </span>
              <span aria-hidden="true" className="mt-1 flex items-center gap-1.5">
                {PRESET_SWATCHES[preset].map((swatch) => (
                  <span
                    key={swatch}
                    className={`size-5 rounded-full border border-admin-border/60 ${swatch}`}
                  />
                ))}
              </span>
            </Button>
          );
        })}
      </fieldset>

      <p id="theme-preset-hint" className="text-[11px] text-muted-foreground">
        {t("hint")}
      </p>

      {isPending && (
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          {t("applying")}
        </p>
      )}

      {feedback !== null && !isPending && (
        <p
          role={feedback.success ? "status" : "alert"}
          className={
            feedback.success
              ? "rounded-lg border border-admin-accent-ink/30 bg-admin-hover-soft px-3 py-2 text-xs font-medium text-admin-foreground"
              : "rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
          }
        >
          {feedback.success
            ? t("success")
            : t(`errors.${feedback.message}`)}
        </p>
      )}
    </div>
  );
}
