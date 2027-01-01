import * as Sentry from "@sentry/nextjs";

import {
  isAuthSurfacePath,
  redactBreadcrumb,
  redactClientEvent,
} from "./lib/observability";

/**
 * Sentry en el navegador.
 *
 * - El flujo `/[locale]/auth/...` (login y reto OTP) se excluye por completo:
 *   `beforeSend` descarta esos eventos y Replay no graba sus segmentos.
 * - Replay enmascara todo el texto y las entradas, y bloquea los medios.
 * - Muestreos conservadores en producción: 2 % de trazas y 1 % de sesiones
 *   grabadas (20 % de las sesiones con error), siempre enmascaradas.
 */
const dsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() ||
  process.env.SENTRY_DSN?.trim();

if (dsn) {
  const isProduction = process.env.NODE_ENV === "production";
  const environment =
    process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT?.trim() ||
    process.env.NODE_ENV ||
    "development";
  const release = process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim();

  Sentry.init({
    dsn,
    environment,
    ...(release === undefined || release === "" ? {} : { release }),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      hostName: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: isProduction ? 0.02 : 0,
    replaysSessionSampleRate: isProduction ? 0.01 : 0,
    replaysOnErrorSampleRate: isProduction ? 0.2 : 0,
    initialScope: {
      tags: { runtime: "browser" },
    },
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        maskAllInputs: true,
        blockAllMedia: true,
        networkDetailAllowUrls: [],
        beforeAddRecordingEvent: (event) =>
          isAuthSurfacePath(globalThis.location.pathname) ? null : event,
      }),
    ],
    beforeSend: redactClientEvent,
    beforeBreadcrumb: redactBreadcrumb,
  });
}

/** Instrumenta las transiciones del App Router (nombres de ruta, no URLs). */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
