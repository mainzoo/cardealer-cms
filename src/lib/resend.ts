import { Resend } from "resend";
import { getTranslations } from "next-intl/server";
import { ChallengeEmail } from "@/emails/challenge";
import { routing, type Locale } from "@/i18n/routing";

/**
 * Error de entrega del correo OTP.
 *
 * Nunca transporta el mensaje del proveedor: ese mensaje puede incluir el
 * destinatario o detalles de la API. La causa original se reporta una sola vez
 * desde `src/lib/otp.ts` con un `correlationId` opaco.
 */
export class ChallengeEmailDeliveryError extends Error {
  readonly code = "CHALLENGE_EMAIL_DELIVERY_FAILED";

  constructor() {
    super("[resend] Challenge email delivery failed");
    this.name = "ChallengeEmailDeliveryError";
  }
}

/**
 * Error de configuración de Resend (API key o remitente ausentes).
 * Solo nombra la variable faltante, nunca su valor.
 */
export class ChallengeEmailConfigError extends Error {
  readonly code = "CHALLENGE_EMAIL_NOT_CONFIGURED";
  readonly variable: string;

  constructor(variable: "RESEND_API_KEY" | "RESEND_FROM_EMAIL") {
    super(`[resend] ${variable} is not configured`);
    this.name = "ChallengeEmailConfigError";
    this.variable = variable;
  }
}

interface SendChallengeEmailParams {
  to: string;
  code: string;
  locale?: Locale | undefined;
}

/**
 * El cliente se crea de forma perezosa: `new Resend()` lanza si falta la API
 * key, y hacerlo a nivel de módulo rompería `next build` en entornos sin
 * secretos configurados.
 */
function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new ChallengeEmailConfigError("RESEND_API_KEY");
  }

  return new Resend(apiKey);
}

function getFromAddress(): string {
  const from = process.env.RESEND_FROM_EMAIL;

  if (!from) {
    throw new ChallengeEmailConfigError("RESEND_FROM_EMAIL");
  }

  return from;
}

export async function sendChallengeEmail({
  to,
  code,
  locale = routing.defaultLocale,
}: SendChallengeEmailParams): Promise<void> {
  const t = await getTranslations({
    locale,
    namespace: "Auth.challenge.email",
  });

  const { error } = await getResendClient().emails.send({
    from: getFromAddress(),
    to,
    subject: t("subject"),
    react: ChallengeEmail({
      code,
      preview: t("preview"),
      title: t("title"),
      description: t("description"),
      hint: t("hint"),
      footer: t("footer"),
    }),
  });

  if (error) {
    // Sin `error.message`: puede contener el destinatario o detalles de la API.
    throw new ChallengeEmailDeliveryError();
  }
}
