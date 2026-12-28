import { z } from "zod";

/** Presets de paleta soportados por el sitio y el panel. */
export const THEME_PRESET_VALUES = ["grayscale", "miami-vice"] as const;

export const themePresetSchema = z.enum(THEME_PRESET_VALUES);

export type ThemePreset = z.infer<typeof themePresetSchema>;

export const DEFAULT_THEME_PRESET: ThemePreset = "grayscale";
