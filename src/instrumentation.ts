import * as Sentry from "@sentry/nextjs";

/**
 * Instrumentación del servidor de Next.js.
 *
 * `register` se ejecuta una sola vez por instancia; la configuración de Sentry
 * se importa de forma dinámica solo en el runtime Node.js para no cargarla en
 * otros runtimes. `onRequestError` reporta errores de render, server actions y
 * rutas con la correlación y el saneado de `src/lib/observability.ts`.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
