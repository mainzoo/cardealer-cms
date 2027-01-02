import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { normalizeEmail } from "@/lib/normalize-email";

/**
 * Tipos de identificador que se hashean antes de entrar en Redis.
 * Nunca se envían correos, IDs ni IPs en claro a las claves de Upstash.
 */
export type AuthIdentifierKind = "ip" | "email" | "user";

const DEFAULT_TRUSTED_PROXY_HOPS = 1;

function getHmacSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();

  if (!secret) {
    throw new Error("[auth] AUTH_SECRET is required for opaque identifiers");
  }

  return secret;
}

/**
 * HMAC-SHA256 con dominio separado por tipo de identidad. Base64url mantiene
 * las claves de Redis cortas y seguras para usarse en prefijos ya aislados.
 */
export function hashAuthIdentifier(
  kind: AuthIdentifierKind,
  value: string,
): string {
  return createHmac("sha256", getHmacSecret())
    .update(`cardealer:auth:${kind}\0${value}`, "utf8")
    .digest("base64url");
}

export function getEmailRateLimitKey(email: string): string {
  return hashAuthIdentifier("email", normalizeEmail(email));
}

export function getUserRateLimitKey(userId: string): string {
  return hashAuthIdentifier("user", userId);
}

/** Clave compuesta opaca para cuotas IP+identidad. */
export function getPairRateLimitKey(first: string, second: string): string {
  return `${first}:${second}`;
}

function normalizeIp(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;

  let candidate = raw;

  if (raw.startsWith("[")) {
    const closingIndex = raw.indexOf("]");
    if (closingIndex === -1) return null;
    candidate = raw.slice(1, closingIndex);
  }

  return isIP(candidate) === 0 ? null : candidate;
}

function readTrustedProxyHops(): number {
  const parsed = Number(process.env.AUTH_TRUSTED_PROXY_HOPS);

  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_TRUSTED_PROXY_HOPS;
}

/**
 * Cabeceras de proxy solo se confían con `AUTH_TRUSTED_PROXY=true`.
 *
 * `AUTH_TRUSTED_PROXY_HOPS` indica cuántos proxies de confianza hay desde el
 * borde; se toma la entrada correspondiente contando desde la derecha para no
 * aceptar valores inyectados por el cliente a la izquierda de la cadena.
 */
async function readTrustedClientIp(): Promise<string | null> {
  if (process.env.AUTH_TRUSTED_PROXY !== "true") {
    return null;
  }

  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");

  if (forwarded) {
    const chain = forwarded
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    const index = chain.length - readTrustedProxyHops();

    if (index >= 0) {
      const candidate = normalizeIp(chain[index]);
      if (candidate !== null) return candidate;
    }
  }

  return normalizeIp(headerStore.get("x-real-ip"));
}

/**
 * Clave opaca de la IP del request. Si no hay un proxy confiable o la IP no es
 * válida, se usa un identificador fijo hasheado (fallo cerrado, sin inventar
 * `127.0.0.1`: todos los requests no identificables comparten la misma cuota).
 */
export async function getClientIpKey(): Promise<string> {
  return hashAuthIdentifier("ip", (await readTrustedClientIp()) ?? "unavailable");
}
