import { bcryptPasswordCompare, bcryptPasswordHash } from "@/lib/bcrypt";
import {
  getPairRateLimitKey,
  getUserRateLimitKey,
} from "@/lib/auth/request-ip";
import { isOtpDemoModeEnabled } from "@/lib/otp-demo";
import {
  otpSendHourlyLimiter,
  otpSendIpLimiter,
  otpSendIpUserLimiter,
  otpSendLimiter,
  otpVerifyIpLimiter,
  otpVerifyIpUserLimiter,
  otpVerifyLimiter,
  secondsUntil,
} from "@/lib/otp-rate-limit";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis-store";
import {
  ChallengeEmailDeliveryError,
  sendChallengeEmail,
} from "@/lib/resend";
import {
  captureUnexpectedError,
  markErrorAsReported,
} from "@/lib/observability";
import { routing, type Locale } from "@/i18n/routing";

/** Vigencia del reto OTP (1 hora). */
const OTP_TTL_SECONDS = 3600;
const OTP_LENGTH = 6;
/** 10^6, cota superior exclusiva del código. */
const OTP_RANGE = 10 ** OTP_LENGTH;
/** Intentos fallidos permitidos antes de invalidar el reto. */
const MAX_ATTEMPTS = 5;
/** Concesión de la reclamación atómica mientras se actualiza PostgreSQL. */
const CLAIM_LEASE_MS = 30_000;

/**
 * El reto se guarda como hash (no JSON) para operar con Lua de forma atómica:
 * `challengeId`, `codeHash`, `email`, `sessionToken`, `attempts`, `claim` y
 * `claimTtl`.
 */
export type ChallengeStatus =
  | "SUCCESS"
  | "CHALLENGE_NOT_FOUND"
  | "INVALID_CODE"
  | "SESSION_NOT_FOUND"
  | "TOO_MANY_ATTEMPTS"
  | "RATE_LIMITED"
  | "VERIFICATION_IN_PROGRESS";

export interface CompleteChallengeResult {
  status: ChallengeStatus;
  retryAfterSeconds?: number;
}

export type IssueChallengeStatus =
  | "SENT"
  | "RESEND_COOLDOWN"
  | "SEND_LIMIT_REACHED";

export interface IssueChallengeResult {
  status: IssueChallengeStatus;
  retryAfterSeconds?: number;
  /**
   * Solo presente en modo demo local: código en claro devuelto al llamador para
   * poder completar el reto sin correo. Nunca se guarda en Redis ni en logs.
   *
   * // TODO(remove-before-main): otp-demo-mode
   */
  demoCode?: string;
}

interface ChallengeRecord {
  challengeId: string;
  codeHash: string;
  email: string;
  sessionToken: string;
  attempts: number;
}

const challengeKey = (userId: string) => `otp:uid-${userId}`;

/**
 * Crea/rota el reto asociándolo a una generación (`challengeId`) y a la sesión
 * que debe verificarse. Descarta cualquier reclamación previa.
 */
const ISSUE_SCRIPT = `
redis.call('HSET', KEYS[1],
  'challengeId', ARGV[1],
  'codeHash', ARGV[2],
  'email', ARGV[3],
  'sessionToken', ARGV[4],
  'attempts', '0')
redis.call('HDEL', KEYS[1], 'claim', 'claimTtl')
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[5]))
return 'OK'
`;

/** Incrementa el contador de fallos y borra el reto al alcanzar el máximo. */
const INCREMENT_ATTEMPTS_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return -1 end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
local max = tonumber(ARGV[1])
if attempts >= max then
  redis.call('DEL', KEYS[1])
  return max
end
return attempts
`;

/**
 * Reclama el reto de forma atómica (compare-and-set de `challengeId` + lease).
 * Devuelve `MISSING`, `STALE`, `CLAIMED` u `OK`.
 */
const CLAIM_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 'MISSING' end
if redis.call('HGET', KEYS[1], 'challengeId') ~= ARGV[1] then return 'STALE' end
local claim = redis.call('HGET', KEYS[1], 'claim')
if claim and claim ~= '' then return 'CLAIMED' end
local pttl = redis.call('PTTL', KEYS[1])
if pttl <= 0 then return 'MISSING' end
redis.call('HSET', KEYS[1], 'claim', ARGV[2], 'claimTtl', tostring(pttl))
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[3]))
return 'OK'
`;

/** Libera una reclamación solo si sigue siendo la misma y restaura el TTL. */
const RELEASE_CLAIM_SCRIPT = `
local claim = redis.call('HGET', KEYS[1], 'claim')
if claim ~= ARGV[1] then return 0 end
local pttl = tonumber(redis.call('HGET', KEYS[1], 'claimTtl') or '0')
redis.call('HDEL', KEYS[1], 'claim', 'claimTtl')
if pttl and pttl > 0 then redis.call('PEXPIRE', KEYS[1], pttl) end
return 1
`;

/** Borra el reto solo si sigue siendo la generación reclamada. */
const FINALIZE_SCRIPT = `
if redis.call('HGET', KEYS[1], 'challengeId') ~= ARGV[1] then return 0 end
local claim = redis.call('HGET', KEYS[1], 'claim')
if claim and claim ~= '' and claim ~= ARGV[2] then return 0 end
return redis.call('DEL', KEYS[1])
`;

/** Borra el reto solo si la generación es la que falló al enviarse. */
const DELETE_GENERATION_SCRIPT = `
if redis.call('HGET', KEYS[1], 'challengeId') ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])
`;

async function readChallenge(userId: string): Promise<ChallengeRecord | null> {
  const payload = await redis.hgetall<Record<string, string | number>>(
    challengeKey(userId),
  );

  if (!payload) {
    return null;
  }

  const { challengeId, codeHash, email, sessionToken } = payload;

  if (
    typeof challengeId !== "string" ||
    typeof codeHash !== "string" ||
    typeof email !== "string" ||
    typeof sessionToken !== "string"
  ) {
    return null;
  }

  return {
    challengeId,
    codeHash,
    email,
    sessionToken,
    attempts: Number(payload.attempts ?? 0),
  };
}

/**
 * Código numérico de 6 dígitos con `crypto.getRandomValues`.
 *
 * `2^32` no es múltiplo de `10^6`, así que se descartan los valores del tramo
 * incompleto (rejection sampling) para evitar sesgo de módulo.
 */
function generateChallengeCode(): string {
  const limit = Math.floor(0x1_0000_0000 / OTP_RANGE) * OTP_RANGE;
  const buffer = new Uint32Array(1);

  let value = 0;
  do {
    globalThis.crypto.getRandomValues(buffer);
    value = buffer[0] ?? 0;
  } while (value >= limit);

  return String(value % OTP_RANGE).padStart(OTP_LENGTH, "0");
}

/**
 * Genera un código, lo persiste hasheado en Redis (ligado a la sesión activa) y
 * lo envía por correo.
 *
 * Los límites de envío se aplican antes de generar o enviar nada. Si el correo
 * falla se borra únicamente esa generación, de modo que una emisión concurrente
 * más reciente no se vea afectada.
 */
export async function issueChallenge(
  userId: string,
  email: string,
  locale: Locale = routing.defaultLocale,
  ipKey: string,
  sessionToken?: string,
): Promise<IssueChallengeResult> {
  const userKey = getUserRateLimitKey(userId);

  const sendLimit = await otpSendLimiter.limit(userKey);

  if (!sendLimit.success) {
    return {
      status: "RESEND_COOLDOWN",
      retryAfterSeconds: secondsUntil(sendLimit.reset),
    };
  }

  const hourlyLimit = await otpSendHourlyLimiter.limit(userKey);

  if (!hourlyLimit.success) {
    return {
      status: "SEND_LIMIT_REACHED",
      retryAfterSeconds: secondsUntil(hourlyLimit.reset),
    };
  }

  const ipSendLimit = await otpSendIpLimiter.limit(ipKey);

  if (!ipSendLimit.success) {
    return {
      status: "SEND_LIMIT_REACHED",
      retryAfterSeconds: secondsUntil(ipSendLimit.reset),
    };
  }

  const ipUserSendLimit = await otpSendIpUserLimiter.limit(
    getPairRateLimitKey(ipKey, userKey),
  );

  if (!ipUserSendLimit.success) {
    return {
      status: "SEND_LIMIT_REACHED",
      retryAfterSeconds: secondsUntil(ipUserSendLimit.reset),
    };
  }

  const session = sessionToken
    ? { sessionToken }
    : await prisma.session.findFirst({
        where: {
          userId,
          require2fa: true,
          expires: { gt: new Date() },
        },
        orderBy: { expires: "desc" },
        select: { sessionToken: true },
      });

  if (!session) {
    const error = new Error("[otp] No active session to bind the challenge");
    const correlationId = captureUnexpectedError(error, {
      operation: "otp.issue.session-missing",
      tags: { stage: "bind-session" },
    });

    console.error("[otp] challenge issue aborted", correlationId);
    throw error;
  }

  const code = generateChallengeCode();
  const codeHash = await bcryptPasswordHash(code);
  const challengeId = crypto.randomUUID();
  const key = challengeKey(userId);

  // TODO(remove-before-main): otp-demo-mode
  const demoMode = isOtpDemoModeEnabled();

  await redis.eval<string[], string>(ISSUE_SCRIPT, [key], [
    challengeId,
    codeHash,
    email,
    session.sessionToken,
    String(OTP_TTL_SECONDS),
  ]);

  try {
    if (!demoMode) {
      await sendChallengeEmail({ to: email, code, locale });
    }
  } catch (error) {
    // Se reporta una sola vez, sin correo, código ni respuesta del proveedor.
    const correlationId = captureUnexpectedError(error, {
      operation: "otp.issue.send-email",
      tags: { stage: "send-email" },
    });

    await redis.eval<string[], number>(DELETE_GENERATION_SCRIPT, [key], [
      challengeId,
    ]);

    console.error("[otp] challenge email delivery failed", correlationId);

    const deliveryError = new ChallengeEmailDeliveryError();
    markErrorAsReported(deliveryError, correlationId);
    throw deliveryError;
  }

  // En demo se devuelve el código en claro solo en esta respuesta de emisión;
  // Redis conserva exclusivamente el hash.
  return demoMode ? { status: "SENT", demoCode: code } : { status: "SENT" };
}

/**
 * Verifica el código OTP y marca como verificada la sesión ligada al reto.
 *
 * El reto se reclama atómicamente antes de tocar PostgreSQL: si la
 * actualización falla, la reclamación se libera y el reto sigue utilizable; si
 * dos peticiones compiten, solo una puede reclamarlo.
 */
export async function completeChallenge(
  userId: string,
  code: string,
  ipKey: string,
): Promise<CompleteChallengeResult> {
  const userKey = getUserRateLimitKey(userId);

  const verifyLimit = await otpVerifyLimiter.limit(userKey);

  if (!verifyLimit.success) {
    return {
      status: "RATE_LIMITED",
      retryAfterSeconds: secondsUntil(verifyLimit.reset),
    };
  }

  const ipVerifyLimit = await otpVerifyIpLimiter.limit(ipKey);

  if (!ipVerifyLimit.success) {
    return {
      status: "RATE_LIMITED",
      retryAfterSeconds: secondsUntil(ipVerifyLimit.reset),
    };
  }

  const ipUserVerifyLimit = await otpVerifyIpUserLimiter.limit(
    getPairRateLimitKey(ipKey, userKey),
  );

  if (!ipUserVerifyLimit.success) {
    return {
      status: "RATE_LIMITED",
      retryAfterSeconds: secondsUntil(ipUserVerifyLimit.reset),
    };
  }

  const key = challengeKey(userId);
  const challenge = await readChallenge(userId);

  if (!challenge) {
    return { status: "CHALLENGE_NOT_FOUND" };
  }

  if (challenge.attempts >= MAX_ATTEMPTS) {
    await redis.del(key);
    return { status: "TOO_MANY_ATTEMPTS" };
  }

  const codeMatches = await bcryptPasswordCompare(code, challenge.codeHash);

  if (!codeMatches) {
    const attempts = await redis.eval<string[], number>(
      INCREMENT_ATTEMPTS_SCRIPT,
      [key],
      [String(MAX_ATTEMPTS)],
    );

    return {
      status: attempts >= MAX_ATTEMPTS ? "TOO_MANY_ATTEMPTS" : "INVALID_CODE",
    };
  }

  const claimId = crypto.randomUUID();
  const claim = await redis.eval<string[], string>(CLAIM_SCRIPT, [key], [
    challenge.challengeId,
    claimId,
    String(CLAIM_LEASE_MS),
  ]);

  if (claim === "MISSING" || claim === "STALE") {
    return { status: "CHALLENGE_NOT_FOUND" };
  }

  if (claim === "CLAIMED") {
    return { status: "VERIFICATION_IN_PROGRESS" };
  }

  try {
    const updated = await prisma.session.updateMany({
      where: {
        sessionToken: challenge.sessionToken,
        userId,
        require2fa: true,
        expires: { gt: new Date() },
      },
      data: { require2fa: false },
    });

    if (updated.count === 0) {
      // Puede ser una verificación concurrente ya aplicada (idempotente) o una
      // sesión inexistente/expirada.
      const existing = await prisma.session.findUnique({
        where: { sessionToken: challenge.sessionToken },
        select: { userId: true, require2fa: true, expires: true },
      });

      const alreadyVerified =
        existing !== null &&
        existing.userId === userId &&
        existing.require2fa === false &&
        existing.expires.getTime() > Date.now();

      if (!alreadyVerified) {
        await redis.eval<string[], number>(RELEASE_CLAIM_SCRIPT, [key], [
          claimId,
        ]);
        return { status: "SESSION_NOT_FOUND" };
      }
    }
  } catch (error) {
    await redis.eval<string[], number>(RELEASE_CLAIM_SCRIPT, [key], [claimId]);
    throw error;
  }

  await redis.eval<string[], number>(FINALIZE_SCRIPT, [key], [
    challenge.challengeId,
    claimId,
  ]);

  return { status: "SUCCESS" };
}
