import { Ratelimit } from "@upstash/ratelimit";
import { CredentialsSignin } from "next-auth";
import { redis } from "@/lib/redis-store";

/**
 * Limitadores dedicados al flujo OTP/2FA.
 *
 * Se usan instancias propias (con prefijos distintos) para no alterar el
 * `ratelimit` genérico de `src/lib/redis-store.ts` ni compartir cuotas con
 * otras rutas.
 */

/** Un único envío cada 60 s por usuario. */
export const otpSendLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(1, "60 s"),
  prefix: "cardealer:otp:send",
  analytics: false,
});

/** Máximo de 5 envíos por hora y usuario. */
export const otpSendHourlyLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "1 h"),
  prefix: "cardealer:otp:send-hourly",
  analytics: false,
});

/** Máximo de 10 verificaciones por 15 minutos y usuario. */
export const otpVerifyLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "15 m"),
  prefix: "cardealer:otp:verify",
  analytics: false,
});

/** 5 fallos de credenciales por 15 minutos y email normalizado. */
export const loginFailureLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "15 m"),
  prefix: "cardealer:auth:login",
  analytics: false,
});

/** Segundos restantes hasta `reset` (nunca menos de 1). */
export function secondsUntil(reset: number, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((reset - now) / 1000));
}

/**
 * Error de credenciales con un `code` propio para que `signInAction` pueda
 * distinguir el límite de intentos de unas credenciales inválidas.
 */
export class RateLimitError extends CredentialsSignin {
  code = "rate_limited";
}