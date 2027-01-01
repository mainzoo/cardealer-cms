"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import * as Sentry from "@sentry/nextjs";

import { createCorrelationId } from "@/lib/observability";

/**
 * Límite de error raíz de React.
 *
 * Reemplaza por completo el layout, así que no hay `NextIntlClientProvider` ni
 * acceso a `next-intl`: el texto se resuelve con un diccionario mínimo de dos
 * idiomas (el mismo par que `messages/en.json` / `messages/es.json`) leído de
 * `document.documentElement.lang` después del montaje.
 *
 * Nunca se muestra el mensaje del error al usuario; solo una referencia opaca
 * que coincide con el tag `correlation_id` del evento en Sentry.
 */
type Locale = "en" | "es";

const COPY: Record<
  Locale,
  { title: string; body: string; retry: string; reference: string }
> = {
  en: {
    title: "Something went wrong",
    body: "This page could not be rendered. Try again; if the problem persists, share the reference below with support.",
    retry: "Try again",
    reference: "Reference",
  },
  es: {
    title: "Algo salió mal",
    body: "Esta página no se pudo renderizar. Inténtalo de nuevo; si el problema continúa, comparte la referencia de abajo con soporte.",
    retry: "Reintentar",
    reference: "Referencia",
  },
};

function resolveLocale(): Locale {
  if (typeof document === "undefined") return "en";

  return document.documentElement.lang.toLowerCase().startsWith("es")
    ? "es"
    : "en";
}

/** El idioma del documento no cambia durante la vida del boundary. */
function subscribeToLocale(): () => void {
  return () => {};
}

function getLocaleSnapshot(): Locale {
  return resolveLocale();
}

function getServerLocaleSnapshot(): Locale {
  return "en";
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useSyncExternalStore(
    subscribeToLocale,
    getLocaleSnapshot,
    getServerLocaleSnapshot,
  );
  const [correlationId] = useState<string>(() => createCorrelationId());
  const reportedRef = useRef(false);
  const copy = COPY[locale];

  useEffect(() => {
    if (reportedRef.current) return;

    reportedRef.current = true;

    Sentry.withScope((scope) => {
      scope.setLevel("fatal");
      scope.setTag("correlation_id", correlationId);
      scope.setTag("operation", "app.global-error");
      scope.setTag("surface", "global-error");
      Sentry.captureException(error);
    });
  }, [correlationId, error]);

  return (
    <html lang={locale}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0b0d",
          color: "#f4f4f5",
          fontFamily: "system-ui, sans-serif",
          padding: "2rem",
        }}
      >
        <main style={{ maxWidth: "32rem", width: "100%" }}>
          <h1 style={{ fontSize: "1.5rem", margin: "0 0 0.75rem" }}>
            {copy.title}
          </h1>
          <p style={{ margin: "0 0 1.5rem", lineHeight: 1.6, opacity: 0.8 }}>
            {copy.body}
          </p>
          <p style={{ margin: "0 0 1.5rem", fontSize: "0.8rem", opacity: 0.6 }}>
            {copy.reference}: <code>{correlationId}</code>
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              cursor: "pointer",
              borderRadius: "0.5rem",
              border: "1px solid #3f3f46",
              background: "#18181b",
              color: "inherit",
              padding: "0.5rem 1rem",
              fontSize: "0.875rem",
            }}
          >
            {copy.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
