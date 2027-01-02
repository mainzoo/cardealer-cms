import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { SentryBuildOptions } from "@sentry/nextjs/config";

const withNextIntl = createNextIntlPlugin();

interface R2RemotePattern {
  protocol: "https";
  hostname: string;
  pathname?: string;
}

/** Solo el host público de R2, sin comodines sobre el bucket. */
function getR2RemotePattern(): R2RemotePattern | null {
  const raw = process.env.R2_PUBLIC_BASE_URL?.trim();

  if (!raw) return null;

  try {
    const url = new URL(raw);

    if (url.protocol !== "https:") return null;

    const pathname = url.pathname.replace(/\/+$/, "");

    return pathname.length > 0
      ? {
          protocol: "https",
          hostname: url.hostname,
          pathname: `${pathname}/**`,
        }
      : { protocol: "https", hostname: url.hostname };
  } catch {
    return null;
  }
}

const r2RemotePattern = getR2RemotePattern();

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
      },
      {
        protocol: "https",
        hostname: "vl.imgix.net",
      },
      ...(r2RemotePattern ? [r2RemotePattern] : []),
    ],
  },
  experimental: {
    agentFeedback: true,
    // La subida viaja como multipart a una Server Action (máx. 6 MB + margen).
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  /**
   * `sharp` ejecuta binarios nativos que la traza estática puede no resolver
   * (carga dinámica de `@img/sharp-*`). Se incluyen explícitamente para el
   * runtime de Vercel.
   */
  outputFileTracingIncludes: {
    "/*": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const sentryOrg = process.env.SENTRY_ORG?.trim();
const sentryProject = process.env.SENTRY_PROJECT?.trim();
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN?.trim();

/**
 * Build de Sentry.
 *
 * - Sin `SENTRY_AUTH_TOKEN` no se intenta subir source maps: el build sigue
 *   funcionando igual y `sourcemaps.disable` evita warnings del plugin.
 * - `delete: true` retira los mapas del cliente del output desplegable una vez
 *   que Sentry los ha procesado.
 * - `org`, `project` y `authToken` se omiten cuando no existen para respetar
 *   `exactOptionalPropertyTypes`.
 */
const sentryBuildOptions: SentryBuildOptions = {
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: {
    disable: sentryAuthToken === undefined || sentryAuthToken === "",
    delete: true,
  },
  ...(sentryOrg === undefined || sentryOrg === "" ? {} : { org: sentryOrg }),
  ...(sentryProject === undefined || sentryProject === ""
    ? {}
    : { project: sentryProject }),
  ...(sentryAuthToken === undefined || sentryAuthToken === ""
    ? {}
    : { authToken: sentryAuthToken }),
};

export default withSentryConfig(withNextIntl(nextConfig), sentryBuildOptions);
