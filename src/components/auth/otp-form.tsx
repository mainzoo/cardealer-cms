"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  OneTimePasswordInput,
  type OneTimePasswordInputHandle,
} from "@/components/auth/otp-input";
import {
  OneTimePasswordSchema,
  type OneTimePasswordInput as OtpFormValues,
} from "@/app/schemas/otp.schema";
import {
  completeChallengeAction,
  resendChallengeAction,
  type ChallengeActionState,
} from "@/app/actions/challenge.action";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { OTP_DEMO_STORAGE_KEY } from "@/lib/otp-demo-storage";

const initialVerifyState: ChallengeActionState = {
  success: false,
  message: "",
};

const initialResendState: ChallengeActionState = {
  success: false,
  message: "",
};

interface OtpFormProps {
  email?: string | undefined;
  /** Solo true en desarrollo/demo local; nunca en producción. */
  otpDemoEnabled: boolean;
}

export function OtpForm({ email, otpDemoEnabled }: OtpFormProps) {
  const t = useTranslations("Auth.challenge");
  const locale = useLocale();
  const otpRef = useRef<OneTimePasswordInputHandle | null>(null);
  /** Evita navegaciones repetidas si el componente se re-renderiza. */
  const hasNavigatedRef = useRef(false);
  /** Código OTP de demo (`null` si el modo está desactivado o no hay código). */
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [lastResendDemoCode, setLastResendDemoCode] = useState<string | null>(
    null,
  );
  /** Conserva el código leído para sobrevivir al doble montaje de StrictMode. */
  const demoStorageRef = useRef<string | null>(null);

  const [isVerifyTransitionPending, startVerifyTransition] = useTransition();
  const [isResendTransitionPending, startResendTransition] = useTransition();
  const [verifyState, verifyAction, isVerifyPending] = useActionState(
    completeChallengeAction,
    initialVerifyState,
  );
  const [resendState, resendAction, isResendPending] = useActionState(
    resendChallengeAction,
    initialResendState,
  );

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<OtpFormValues>({
    resolver: zodResolver(OneTimePasswordSchema),
    defaultValues: { code: "" },
    mode: "onTouched",
  });

  const isVerifying = isVerifyPending || isVerifyTransitionPending;
  const isResending = isResendPending || isResendTransitionPending;

  // Al montar (o remontar al volver al reto) el formulario arranca vacío.
  useEffect(() => {
    reset({ code: "" });
    otpRef.current?.focus();
  }, [reset]);

  /**
   * Traspaso del código de demo desde el inicio de sesión: se lee y se borra
   * de inmediato de `sessionStorage`. Nunca se refleja en la URL.
   * TODO(remove-before-main): otp-demo-mode
   */
  useEffect(() => {
    if (demoStorageRef.current === null) {
      try {
        const stored = window.sessionStorage.getItem(OTP_DEMO_STORAGE_KEY);
        if (stored !== null) {
          window.sessionStorage.removeItem(OTP_DEMO_STORAGE_KEY);
        }
        demoStorageRef.current = stored;
      } catch {
        demoStorageRef.current = null;
      }
    }

    const stored = demoStorageRef.current;
    if (stored === null) return;

    // Se difiere un tick para no encadenar un render dentro del efecto.
    const timer = window.setTimeout(() => setDemoCode(stored), 0);

    return () => window.clearTimeout(timer);
  }, []);

  /**
   * Navegación única tras verificar el código.
   *
   * Se usa una navegación de documento (`window.location.replace`) en vez de
   * `router.push` + `router.refresh`:
   *
   * - `push` y `refresh` disparaban dos peticiones RSC a la vez (`dashboard?_rsc`
   *   y `challenge?_rsc`).
   * - El guard del reto (require2fa = false ⇒ panel) y el del panel
   *   (require2fa ≠ false ⇒ reto) son complementarios, así que cualquier
   *   respuesta RSC cacheada antes de la verificación reintroducía el ciclo.
   *
   * Una carga completa descarta el cache del router y relee la sesión desde
   * PostgreSQL, por lo que el bucle no puede reproducirse.
   */
  useEffect(() => {
    if (!verifyState.success || hasNavigatedRef.current) {
      return;
    }

    hasNavigatedRef.current = true;
    window.location.replace(
      getPathname({ href: routes.admin.dashboard, locale }),
    );
  }, [verifyState.success, locale]);

  /**
   * Cada reenvío emite un código nuevo: se limpian las 6 casillas y el foco
   * vuelve a la primera para que el usuario no reenvíe el código anterior.
   * Se depende del objeto `resendState` (no solo de `success`) para que el
   * reseteo se repita en reenvíos consecutivos.
   */
  useEffect(() => {
    if (!resendState.success) {
      return;
    }

    reset({ code: "" });
    otpRef.current?.focus();
  }, [resendState, reset]);

  // Un reenvío en modo demo devuelve un código nuevo: se refleja en render
  // (patrón de ajuste de estado) sin depender de effects adicionales.
  // TODO(remove-before-main): otp-demo-mode
  const resendDemoCode = resendState.demoOtpCode ?? null;

  if (
    otpDemoEnabled &&
    resendDemoCode !== null &&
    resendDemoCode !== lastResendDemoCode
  ) {
    setLastResendDemoCode(resendDemoCode);
    setDemoCode(resendDemoCode);
  }

  const onSubmit = (data: OtpFormValues) => {
    const formData = new FormData();
    formData.append("code", data.code);
    formData.append("locale", locale);

    startVerifyTransition(() => {
      verifyAction(formData);
    });
  };

  const onResend = () => {
    const formData = new FormData();
    formData.append("locale", locale);

    // `resendAction` viene de `useActionState`: debe invocarse dentro de una
    // transición para que `isPending` se actualice correctamente.
    startResendTransition(() => {
      resendAction(formData);
    });
  };

  /** Rellena las 6 casillas con el código de demo sin disparar el envío. */
  const fillDemoCode = () => {
    if (demoCode === null) return;

    setValue("code", demoCode, { shouldValidate: true, shouldTouch: true });
    otpRef.current?.focus();
  };

  const fieldError = (code: string | undefined) => {
    switch (code) {
      case "CODE_REQUIRED":
        return t("errors.CODE_REQUIRED");
      case "INVALID_CODE":
        return t("errors.INVALID_CODE");
      case undefined:
        return null;
      default:
        return t("errors.INVALID_CODE");
    }
  };

  const verifyError = (state: ChallengeActionState) => {
    switch (state.message) {
      case "CHALLENGE_NOT_FOUND":
        return t("errors.CHALLENGE_NOT_FOUND");
      case "INVALID_CODE":
        return t("errors.INVALID_CODE");
      case "SESSION_NOT_FOUND":
        return t("errors.SESSION_NOT_FOUND");
      case "TOO_MANY_ATTEMPTS":
        return t("errors.TOO_MANY_ATTEMPTS");
      case "RATE_LIMITED":
        return t("errors.RATE_LIMITED", {
          seconds: state.retryAfterSeconds ?? 60,
        });
      case "VERIFICATION_IN_PROGRESS":
        return t("errors.VERIFICATION_IN_PROGRESS");
      case "ERROR":
        return t("errors.ERROR");
      case "":
        return null;
      default:
        return null;
    }
  };

  const resendError = (state: ChallengeActionState) => {
    switch (state.message) {
      case "RESEND_COOLDOWN":
        return t("errors.RESEND_COOLDOWN", {
          seconds: state.retryAfterSeconds ?? 60,
        });
      case "SEND_LIMIT_REACHED":
        return t("errors.SEND_LIMIT_REACHED", {
          seconds: state.retryAfterSeconds ?? 3600,
        });
      case "SESSION_NOT_FOUND":
        return t("errors.SESSION_NOT_FOUND");
      case "ERROR":
        return t("errors.ERROR");
      case "":
        return null;
      default:
        return null;
    }
  };

  const errorMessage = verifyError(verifyState);
  const resendErrorMessage = resendError(resendState);

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex w-full flex-col gap-4"
      noValidate
      autoComplete="off"
    >
      {otpDemoEnabled && (
        <div
          role="note"
          className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-left text-xs"
        >
          <p className="font-semibold text-foreground">{t("demo.title")}</p>
          <p className="leading-relaxed text-muted-foreground">
            {demoCode !== null ? t("demo.description") : t("demo.noCode")}
          </p>
          {demoCode !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">
                {t("demo.codeLabel")}
              </span>
              <code className="rounded-md bg-background px-2 py-0.5 font-mono text-sm font-semibold tracking-[0.2em] text-foreground">
                {demoCode}
              </code>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="gap-1.5 border-border"
                onClick={fillDemoCode}
              >
                {t("demo.autofill")}
              </Button>
            </div>
          )}
        </div>
      )}

      <Controller
        control={control}
        name="code"
        render={({ field }) => (
          <OneTimePasswordInput
            ref={otpRef}
            value={field.value}
            onChange={field.onChange}
            disabled={isVerifying}
            invalid={Boolean(errors.code)}
          />
        )}
      />

      {errors.code?.message && (
        <p role="alert" className="text-center text-xs text-destructive">
          {fieldError(errors.code.message)}
        </p>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {errorMessage}
        </p>
      )}

      {resendState.success && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted px-3 py-2 text-xs font-medium text-muted-foreground"
        >
          {otpDemoEnabled ? t("demo.resent") : t("resent")}
        </p>
      )}

      {resendErrorMessage && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {resendErrorMessage}
        </p>
      )}

      {email && (
        <p className="text-center text-xs text-muted-foreground">
          {otpDemoEnabled
            ? t("demo.emailSkipped", { email })
            : t("sentTo", { email })}
        </p>
      )}

      <Button type="submit" disabled={isVerifying} className="w-full gap-2">
        {isVerifying ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <ShieldCheck className="size-4" aria-hidden="true" />
        )}
        {isVerifying ? t("submitting") : t("submit")}
      </Button>

      <Button
        type="button"
        variant="ghost"
        onClick={onResend}
        disabled={isResending || isVerifying}
        className="w-full gap-2"
      >
        {isResending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="size-4" aria-hidden="true" />
        )}
        {isResending ? t("resending") : t("resend")}
      </Button>

      <p aria-live="polite" className="sr-only">
        {isVerifying
          ? t("verifyingStatus")
          : isResending
            ? t("resending")
            : ""}
      </p>
    </form>
  );
}
