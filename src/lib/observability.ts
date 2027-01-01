import {
  type Breadcrumb,
  type ErrorEvent,
  captureException,
  captureMessage,
  withScope,
} from "@sentry/nextjs";

/**
 * Utilidades de observabilidad compartidas por servidor y cliente.
 *
 * Reglas del proyecto:
 * - Nunca se envían `formData`, respuestas Prisma/Resend, contraseñas, códigos
 *   OTP, `demoOtpCode`, tokens de sesión, cookies, cabeceras de proxy/IP ni
 *   URLs/claves prefirmadas de R2.
 * - La correlación se hace con un identificador opaco generado en la ejecución
 *   (no hay estado a nivel de módulo ni `connection()`).
 * - Los errores de dominio (rate limit, cooldown, credenciales inválidas) no se
 *   reportan: son resultados esperados del flujo, no fallos.
 */

const MAX_TEXT_LENGTH = 280;
const MAX_URL_LENGTH = 200;
const REDACTED = "[redacted]";

/** Tareas del flujo OTP/auth que nunca deben observarse en el cliente. */
const AUTH_SURFACE_PATTERN = /\/auth(\/|$)/i;

/**
 * Patrones de datos sensibles. El orden importa: primero los formatos más
 * específicos (JWT, credenciales, URLs firmadas) y después los genéricos.
 */
const SENSITIVE_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g, REDACTED],
  [/\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `Bearer ${REDACTED}`],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[redacted-email]"],
  [
    /([?&](?:X-Amz-[A-Za-z-]+|x-amz-[A-Za-z-]+|token|signature|sig|key)=)[^&\s"']+/g,
    "$1[redacted]",
  ],
  [/\bhttps?:\/\/[^\s"'<>)]+/gi, "[redacted-url]"],
  [/\b[A-Fa-f0-9]{32,}\b/g, REDACTED],
  [/\b[A-Za-z0-9_-]{40,}\b/g, REDACTED],
  [/\b\d{6}\b/g, "[redacted-code]"],
];

/** Etiquetas permitidas en un evento; cualquier otra se descarta. */
const ALLOWED_TAGS: ReadonlySet<string> = new Set([
  "correlation_id",
  "operation",
  "surface",
  "driver",
  "stage",
  "failed_count",
  "auth_error_type",
  "runtime",
  "handled",
  "error_name",
  "error_code",
]);

const reportedErrors = new WeakSet<Error>();
const errorCorrelationIds = new WeakMap<Error, string>();


export interface SafeErrorDetails {
  name: string;
  message: string;
  code?: string;
}

export interface ObservationContext {
  /** Nombre estable de la operación, p. ej. `auth.sign-in.authorize`. */
  operation: string;
  /** Identificador opaco ya generado en la ejecución (se reutiliza si existe). */
  correlationId?: string;
  /** Etiquetas no sensibles y de cardinalidad baja. */
  tags?: Readonly<Record<string, string>>;
  /** `warning` para fallos absorbidos; `error` por defecto. */
  level?: "error" | "warning";
}

/** Redacta datos sensibles de un texto libre y lo trunca. */
export function sanitizeText(value: string, maxLength: number = MAX_TEXT_LENGTH): string {
  let output = value;

  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    output = output.replace(pattern, replacement);
  }

  return output.length > maxLength ? `${output.slice(0, maxLength)}…` : output;
}

function readSafeCode(error: Error): string | null {
  if (!("code" in error)) return null;

  const candidate = (error as { code?: unknown }).code;

  return typeof candidate === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(candidate)
    ? candidate
    : null;
}

/**
 * Describe un error sin serializar objetos arbitrarios: solo nombre, mensaje
 * saneado y un `code` corto cuando existe (`P2002`, `ECONNRESET`, …).
 */
export function describeError(error: unknown): SafeErrorDetails {
  if (!(error instanceof Error)) {
    return { name: "UnknownError", message: "Non-Error value thrown" };
  }

  const code = readSafeCode(error);
  const name = sanitizeText(error.name, 60);

  return {
    name: name.length > 0 ? name : "Error",
    message: sanitizeText(error.message),
    ...(code === null ? {} : { code }),
  };
}

/** Identificador opaco de correlación, generado dentro de la ejecución. */
export function createCorrelationId(): string {
  return globalThis.crypto.randomUUID();
}

/** Marca un error ya reportado para no duplicarlo en capas superiores. */
function markAsReported(error: unknown, correlationId: string): void {
  if (error instanceof Error) {
    reportedErrors.add(error);
    errorCorrelationIds.set(error, correlationId);
  }
}

/** Devuelve el `correlationId` con el que ya se reportó un error, si existe. */
export function readReportedCorrelationId(error: unknown): string | null {
  return error instanceof Error
    ? (errorCorrelationIds.get(error) ?? null)
    : null;
}

/**
 * Marca un error propio como ya reportado con un `correlationId` conocido.
 * Se usa cuando la capa que reporta envuelve la causa en un error de dominio.
 */
export function markErrorAsReported(
  error: unknown,
  correlationId: string,
): void {
  markAsReported(error, correlationId);
}

export function isAlreadyReported(error: unknown): boolean {
  return error instanceof Error && reportedErrors.has(error);
}

/**
 * Reporta un fallo inesperado y devuelve el `correlationId` usado.
 *
 * El error original se conserva para no perder el stack trace, pero `beforeSend`
 * elimina request, usuario, contexto y cualquier dato adjunto antes de enviarlo.
 */
export function captureUnexpectedError(
  error: unknown,
  context: ObservationContext,
): string {
  const existing = readReportedCorrelationId(error);

  if (existing !== null) return existing;

  const correlationId = context.correlationId ?? createCorrelationId();

  markAsReported(error, correlationId);

  const details = describeError(error);

  withScope((scope) => {
    scope.setLevel(context.level ?? "error");
    scope.setTag("correlation_id", correlationId);
    scope.setTag("operation", context.operation);
    scope.setTag("error_name", details.name);

    if (details.code !== undefined) {
      scope.setTag("error_code", details.code);
    }

    for (const [key, value] of Object.entries(context.tags ?? {})) {
      if (ALLOWED_TAGS.has(key)) {
        scope.setTag(key, value);
      }
    }

    captureException(error);
  });

  return correlationId;
}

/**
 * Hace visible un fallo absorbido (limpieza, borrado best-effort, promoción
 * parcial) sin adjuntar claves, URLs ni objetos de proveedor.
 */
export function reportAbsorbedFailure(
  message: string,
  context: ObservationContext,
): string {
  const correlationId = context.correlationId ?? createCorrelationId();

  withScope((scope) => {
    scope.setLevel(context.level ?? "warning");
    scope.setTag("correlation_id", correlationId);
    scope.setTag("operation", context.operation);
    scope.setTag("handled", "true");

    for (const [key, value] of Object.entries(context.tags ?? {})) {
      if (ALLOWED_TAGS.has(key)) {
        scope.setTag(key, value);
      }
    }

    captureMessage(sanitizeText(message), "warning");
  });

  return correlationId;
}

/**
 * Inspecciona resultados de `Promise.allSettled` y reporta cuántos fallaron.
 * Devuelve el número de rechazos para que el llamador pueda decidir.
 */
export function reportSettledFailures(
  results: readonly PromiseSettledResult<unknown>[],
  context: ObservationContext,
): number {
  const rejected = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );

  if (rejected.length === 0) return 0;

  const unreported = rejected.filter(
    (result) => !isAlreadyReported(result.reason),
  );

  if (unreported.length > 0) {
    reportAbsorbedFailure("Absorbed cleanup failure", {
      operation: context.operation,
      ...(context.correlationId === undefined
        ? {}
        : { correlationId: context.correlationId }),
      tags: { failed_count: String(unreported.length), ...(context.tags ?? {}) },
    });
  }

  return rejected.length;
}

/** El flujo de acceso/OTP nunca se envía desde el cliente. */
/** El flujo de acceso/OTP nunca se envía desde el cliente. */
export function isAuthSurfacePath(pathname: string | undefined): boolean {
  return typeof pathname === "string" && AUTH_SURFACE_PATTERN.test(pathname);
}

function sanitizeUrl(value: string): string {
  return sanitizeText(value, MAX_URL_LENGTH);
}

/**
 * Saneado común de eventos: elimina datos de petición, usuario, contexto,
 * breadcrumbs y adjuntos, y redacta mensajes y stack traces.
 */
export function redactEvent(event: ErrorEvent): ErrorEvent | null {
  delete event.request;
  delete event.user;
  delete event.extra;
  delete event.modules;
  delete event.breadcrumbs;
  delete event.logentry;
  delete event.server_name;

  // Solo se conservan los contextos que enlazan el error con su traza; el
  // resto (device, OS, cultura, etc.) puede contener datos del entorno.
  const trace = event.contexts?.trace;
  const runtime = event.contexts?.runtime;

  if (trace === undefined && runtime === undefined) {
    delete event.contexts;
  } else {
    event.contexts = {
      ...(trace === undefined ? {} : { trace }),
      ...(runtime === undefined ? {} : { runtime }),
    };
  }

  if (typeof event.message === "string") {
    event.message = sanitizeText(event.message);
  }

  if (typeof event.transaction === "string") {
    event.transaction = sanitizeUrl(event.transaction);
  }

  const values = event.exception?.values;

  if (values) {
    for (const exception of values) {
      if (typeof exception.value === "string") {
        exception.value = sanitizeText(exception.value);
      }

      if (exception.mechanism) {
        delete exception.mechanism.data;
      }

      const frames = exception.stacktrace?.frames;

      if (frames) {
        for (const frame of frames) {
          delete frame.vars;
        }
      }
    }
  }

  if (event.tags) {
    event.tags = Object.fromEntries(
      Object.entries(event.tags).filter(([key]) => ALLOWED_TAGS.has(key)),
    );
  }

  return event;
}

/** Saneado de cliente: además descarta por completo la superficie auth/OTP. */
export function redactClientEvent(event: ErrorEvent): ErrorEvent | null {
  const requestUrl = event.request?.url;
  const currentPath =
    typeof globalThis.location === "object"
      ? globalThis.location.pathname
      : undefined;

  if (isAuthSurfacePath(requestUrl) || isAuthSurfacePath(currentPath)) {
    return null;
  }

  return redactEvent(event);
}

/** Breadcrumbs sin entradas de consola ni valores de formulario. */
export function redactBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (
    breadcrumb.category === "console" ||
    breadcrumb.category === "ui.input" ||
    breadcrumb.category === "ui.click"
  ) {
    return null;
  }

  if (breadcrumb.data) {
    for (const key of ["url", "from", "to"]) {
      const value = breadcrumb.data[key];

      if (typeof value === "string") {
        breadcrumb.data[key] = sanitizeUrl(value);
      }
    }

    delete breadcrumb.data.body;
    delete breadcrumb.data.headers;
    delete breadcrumb.data.response;
  }

  if (typeof breadcrumb.message === "string") {
    breadcrumb.message = sanitizeText(breadcrumb.message, MAX_URL_LENGTH);
  }

  return breadcrumb;
}
