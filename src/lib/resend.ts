import { Resend } from "resend";
import { getTranslations } from "next-intl/server";
import { ChallengeEmail } from "@/emails/challenge";
import { routing, type Locale } from "@/i18n/routing";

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
    throw new Error("[resend] RESEND_API_KEY is not configured");
  }

  return new Resend(apiKey);
}

function getFromAddress(): string {
  const from = process.env.RESEND_FROM_EMAIL;

  if (!from) {
    throw new Error("[resend] RESEND_FROM_EMAIL is not configured");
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
    throw new Error(`[resend] Failed to send challenge email: ${error.message}`);
  }
}
