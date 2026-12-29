"use client";

import { useActionState, useEffect, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, LogIn } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signInSchema, type SignInInput } from "@/app/schemas/auth.schema";
import {
  signInAction,
  type SignInActionState,
} from "@/app/actions/sign-in.action";
import { routes } from "@/config/routes";
import { OTP_DEMO_STORAGE_KEY } from "@/lib/otp-demo-storage";

const initialState: SignInActionState = {
  success: false,
  message: "",
};

export function SignInForm() {
  const t = useTranslations("Auth.signIn");
  const locale = useLocale();
  const router = useRouter();
  const [isTransitionPending, startTransition] = useTransition();
  const [state, formAction, isActionPending] = useActionState(
    signInAction,
    initialState,
  );

  const isPending = isActionPending || isTransitionPending;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
    mode: "onTouched",
  });

  useEffect(() => {
    if (!state.success) return;

    // El código de demo nunca viaja en la URL: se traspasa por sessionStorage.
    // TODO(remove-before-main): otp-demo-mode
    if (state.demoOtpCode !== undefined) {
      try {
        window.sessionStorage.setItem(
          OTP_DEMO_STORAGE_KEY,
          state.demoOtpCode,
        );
      } catch {
        // Almacenamiento no disponible: el reto permite reenviar el código.
      }
    }

    router.push(routes.challenge);
  }, [state.success, state.demoOtpCode, router]);

  const validationMessage = (code: string | undefined) => {
    switch (code) {
      case "EMAIL_REQUIRED":
        return t("errors.EMAIL_REQUIRED");
      case "INVALID_EMAIL":
        return t("errors.INVALID_EMAIL");
      case "PASSWORD_REQUIRED":
        return t("errors.PASSWORD_REQUIRED");
      case "INVALID_PASSWORD":
        return t("errors.INVALID_PASSWORD");
      case undefined:
        return null;
      default:
        return t("errors.INVALID_INPUT");
    }
  };

  const actionMessage = (code: SignInActionState["message"]) => {
    switch (code) {
      case "INVALID_CREDENTIALS":
        return t("errors.INVALID_CREDENTIALS");
      case "RATE_LIMITED":
        return t("errors.RATE_LIMITED", {
          seconds: state.retryAfterSeconds ?? 60,
        });
      case "ERROR":
        return t("errors.ERROR");
      case "":
        return null;
      default:
        return t("errors.INVALID_INPUT");
    }
  };

  const onSubmit = (data: SignInInput) => {
    const formData = new FormData();
    formData.append("email", data.email);
    formData.append("password", data.password);
    // El locale se valida en el servidor antes de construir la ruta de reto.
    formData.append("locale", locale);

    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="email"
          className="text-sm font-medium text-foreground"
        >
          {t("email")}
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder={t("emailPlaceholder")}
          disabled={isPending}
          aria-invalid={Boolean(errors.email)}
          className="border-input bg-background"
          {...register("email")}
        />
        {errors.email?.message && (
          <p className="text-xs text-destructive">
            {validationMessage(errors.email.message)}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="password"
          className="text-sm font-medium text-foreground"
        >
          {t("password")}
        </label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder={t("passwordPlaceholder")}
          disabled={isPending}
          aria-invalid={Boolean(errors.password)}
          className="border-input bg-background"
          {...register("password")}
        />
        {errors.password?.message && (
          <p className="text-xs text-destructive">
            {validationMessage(errors.password.message)}
          </p>
        )}
      </div>

      {state.message && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {actionMessage(state.message)}
        </p>
      )}

      <Button type="submit" disabled={isPending} className="w-full gap-2">
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <LogIn className="size-4" />
        )}
        {isPending ? t("submitting") : t("submit")}
      </Button>

      <p aria-live="polite" className="sr-only">
        {isPending ? t("submitting") : ""}
      </p>
    </form>
  );
}
