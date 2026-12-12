"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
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
}

export function OtpForm({ email }: OtpFormProps) {
  const t = useTranslations("Auth.challenge");
  const locale = useLocale();
  const otpRef = useRef<OneTimePasswordInputHandle | null>(null);
  /** Evita navegaciones repetidas si el componente se re-renderiza. */
  const hasNavigatedRef = useRef(false);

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
        return t("errors.RATE_LIMITED");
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
          {t("resent")}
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
          {t("sentTo", { email })}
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
