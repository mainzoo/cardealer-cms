import "server-only";

import { cacheLife, cacheTag, updateTag } from "next/cache";
import {
  DEFAULT_THEME_PRESET,
  themePresetSchema,
  type ThemePreset,
} from "@/app/schemas/theme-preset.schema";
import { redis } from "@/lib/redis-store";

/** Clave global del preset de paleta activo. */
const THEME_PRESET_KEY = "cardealer:theme-preset";

/** Tag de caché para invalidar el preset en todas las rutas que lo consumen. */
export const THEME_PRESET_CACHE_TAG = "theme-preset";

/**
 * Lee el preset global desde Redis.
 *
 * Se cachea con `use cache` para que el layout raíz pueda incluirlo en el
 * shell SSR sin convertir todas las páginas en dinámicas. `updateTag` en
 * `saveThemePreset` invalida esta entrada de inmediato.
 */
export async function getThemePreset(): Promise<ThemePreset> {
  "use cache";
  cacheLife("max");
  cacheTag(THEME_PRESET_CACHE_TAG);

  try {
    const stored = await redis.get<string>(THEME_PRESET_KEY);
    const parsed = themePresetSchema.safeParse(stored);

    return parsed.success ? parsed.data : DEFAULT_THEME_PRESET;
  } catch (error) {
    // Si Redis no está disponible, el sitio sigue renderizando con el preset
    // seguro por defecto en lugar de fallar el layout raíz.
    console.error("[theme-preset] Failed to read the active preset", error);
    return DEFAULT_THEME_PRESET;
  }
}

/**
 * Persiste el preset global e invalida su caché.
 *
 * Debe invocarse desde una Server Action: `updateTag` garantiza
 * read-your-own-writes y el siguiente request espera el valor fresco.
 */
export async function saveThemePreset(preset: ThemePreset): Promise<void> {
  await redis.set(THEME_PRESET_KEY, preset);
  updateTag(THEME_PRESET_CACHE_TAG);
}
