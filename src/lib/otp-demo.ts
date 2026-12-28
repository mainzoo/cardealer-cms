import "server-only";

// TODO(remove-before-main): otp-demo-mode
/**
 * Modo demo temporal del flujo OTP.
 *
 * Solo se activa con `OTP_DEMO_MODE=true` y **nunca** en producción. Mientras
 * esté activo, `issueChallenge` omite el envío por Resend y devuelve el código
 * en claro únicamente en la respuesta de emisión (nunca se persiste en Redis
 * ni se registra en logs).
 */
export function isOtpDemoModeEnabled(): boolean {
  // TODO(remove-before-main): otp-demo-mode
  return (
    process.env.OTP_DEMO_MODE === "true" &&
    process.env.NODE_ENV !== "production"
  );
}
