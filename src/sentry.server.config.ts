import * as Sentry from "@sentry/nextjs";

import { redactBreadcrumb, redactEvent } from "./lib/observability";

/**
 * Sentry en el runtime Node.js (y de Bun, vía el export `bun` del SDK).
 *
 * - `SENTRY_DSN` ausente ⇒ integración desactivada: el build y el arranque
 *   local funcionan sin secretos configurados.
 * - `dataCollection` en modo mínimo y `redactEvent` eliminan request, usuario,
 *   cookies, cabeceras, cuerpos y adjuntos antes de enviar cualquier evento.
 * - Los muestreos son conservadores en producción (5 % de trazas).
 */
const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  const isProduction = process.env.NODE_ENV === "production";
  const environment =
    process.env.SENTRY_ENVIRONMENT?.trim() ||
    process.env.NODE_ENV ||
    "development";
  const release = process.env.SENTRY_RELEASE?.trim();

  Sentry.init({
    dsn,
    environment,
    ...(release === undefined || release === "" ? {} : { release }),
    // Postura de mínima recolección: sin usuario, cookies, cabeceras, cuerpos,
    // query params, variables de stack ni datos de consultas/colas/IA.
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
    tracesSampleRate: isProduction ? 0.05 : 0,
    initialScope: {
      tags: { runtime: "server" },
    },
    // Defensa en profundidad: estos códigos son resultados de dominio, no fallos.
    ignoreErrors: [
      /RATE_LIMITED/,
      /RESEND_COOLDOWN/,
      /SEND_LIMIT_REACHED/,
      /INVALID_CREDENTIALS/,
    ],
    beforeSend: redactEvent,
    beforeBreadcrumb: redactBreadcrumb,
  });
}
