"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { LoaderCircle, LogIn } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signInSchema, type SignInInput } from "@/app/schemas/auth.schema";
import { routes } from "@/config/routes";

export function SignInForm() {
  const t = useTranslations("Auth.signIn");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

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

  const onSubmit = () => {
    startTransition(() => {
      router.push(routes.challenge);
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
