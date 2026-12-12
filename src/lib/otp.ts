import { bcryptPasswordCompare, bcryptPasswordHash } from "@/lib/bcrypt";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis-store";
import { sendChallengeEmail } from "@/lib/resend";
import { routing, type Locale } from "@/i18n/routing";

/** Vigencia del reto OTP (1 hora). */
const OTP_TTL_SECONDS = 3600;
const OTP_LENGTH = 6;
/** 10^6, cota superior exclusiva del código. */
const OTP_RANGE = 10 ** OTP_LENGTH;

interface ChallengePayload {
  codeHash: string;
  email: string;
}

export type ChallengeStatus =
  | "SUCCESS"
  | "CHALLENGE_NOT_FOUND"
  | "INVALID_CODE"
  | "SESSION_NOT_FOUND";

export interface CompleteChallengeResult {
  status: ChallengeStatus;
}

const challengeKey = (userId: string) => `otp:uid-${userId}`;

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
 * Genera un código, lo persiste hasheado en Redis y lo envía por correo.
 *
 * Si el envío falla se borra la clave para no dejar un reto que el usuario
 * nunca recibió.
 */
export async function issueChallenge(
  userId: string,
  email: string,
  locale: Locale = routing.defaultLocale,
): Promise<void> {
  const code = generateChallengeCode();
  const codeHash = await bcryptPasswordHash(code);
  const key = challengeKey(userId);

  await redis.set(
    key,
    { codeHash, email } satisfies ChallengePayload,
    { ex: OTP_TTL_SECONDS },
  );

  try {
    await sendChallengeEmail({ to: email, code, locale });
  } catch (error) {
    await redis.del(key);
    throw error;
  }
}

/**
 * Verifica el código OTP y marca como verificada la sesión activa del usuario
 * (`Session.require2fa = false`).
 */
export async function completeChallenge(
  userId: string,
  code: string,
): Promise<CompleteChallengeResult> {
  const key = challengeKey(userId);
  const payload = await redis.get<ChallengePayload>(key);

  if (!payload || typeof payload.codeHash !== "string") {
    return { status: "CHALLENGE_NOT_FOUND" };
  }

  const codeMatches = await bcryptPasswordCompare(code, payload.codeHash);

  // Un código incorrecto no consume el reto: el usuario puede reintentar.
  if (!codeMatches) {
    return { status: "INVALID_CODE" };
  }

  const session = await prisma.session.findFirst({
    where: {
      userId,
      require2fa: true,
      expires: { gt: new Date() },
    },
    orderBy: { expires: "desc" },
    select: { sessionToken: true },
  });

  if (!session) {
    return { status: "SESSION_NOT_FOUND" };
  }

  await prisma.session.update({
    where: { sessionToken: session.sessionToken },
    data: { require2fa: false },
  });

  await redis.del(key);

  return { status: "SUCCESS" };
}
