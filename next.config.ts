import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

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
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);

