"use client";

import React, { useActionState, useEffect, startTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  SubscribeSchema,
  subscribeMessageCodes,
  type SubscribeInput,
  type SubscribeMessageCode,
} from "@/app/schemas/subscribe.schema";
import { subscribeAction, type SubscribeActionState } from "@/app/actions/subscribe.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";

const initialState: SubscribeActionState = {
  success: false,
  message: "",
};

/**
 * Mapeo tipado entre los códigos que devuelve `subscribe.action.ts` (y los que
 * emite `SubscribeSchema`) y las claves reales del namespace `Footer`.
 *
 * `satisfies Record<SubscribeMessageCode, FooterMessageKey>` obliga a cubrir
 * todos los códigos y a que cada valor sea una clave válida del namespace: si
 * se añade un código nuevo al esquema, el compilador exige su traducción.
 */
type FooterMessageKey =
  | "firstNameRequired"
  | "lastNameRequired"
  | "invalidEmail"
  | "invalidInput"
  | "success"
  | "alreadySubscribed"
  | "resubscribed"
  | "subscribeError";

const subscribeMessageKeyByCode = {
  SUBSCRIBED: "success",
  ALREADY_SUBSCRIBED: "alreadySubscribed",
  RESUBSCRIBED: "resubscribed",
  FIRST_NAME_REQUIRED: "firstNameRequired",
  LAST_NAME_REQUIRED: "lastNameRequired",
  INVALID_EMAIL: "invalidEmail",
  INVALID_INPUT: "invalidInput",
  ERROR: "subscribeError",
} as const satisfies Record<SubscribeMessageCode, FooterMessageKey>;

/** Fallback cuando un código no reconocido llega desde el servidor. */
const actionMessageFallback: FooterMessageKey = "subscribeError";

/** Fallback para mensajes de validación de campos del formulario. */
const fieldErrorFallback: FooterMessageKey = "invalidInput";

function isSubscribeMessageCode(code: string): code is SubscribeMessageCode {
  return subscribeMessageCodes.some((known) => known === code);
}

/**
 * El footer mantiene fondo oscuro constante (`bg-footer`) en ambos temas, por lo
 * que los inputs no pueden usar los tokens genéricos de tema (`bg-background`,
 * `border-input`, `text-foreground`): en modo claro dejarían fondo blanco con
 * texto claro. Se fijan explícitamente los tokens del footer y se anulan los
 * overrides `dark:*` del `Input` base para que el resultado sea idéntico en
 * ambos temas.
 */
const fieldClassName =
  "border-footer-border bg-footer-foreground/5 text-footer-foreground text-xs placeholder:text-footer-foreground/60 focus-visible:border-footer-hover focus-visible:ring-footer-hover/30 disabled:bg-footer-foreground/10 dark:border-footer-border dark:bg-footer-foreground/5 dark:disabled:bg-footer-foreground/10";

export function NewsletterForm() {
  const t = useTranslations("Footer");
  const [state, formAction, isPending] = useActionState(subscribeAction, initialState);

  /**
   * Resuelve un código a una clave válida del namespace `Footer` y la traduce.
   * `t.has` no lanza: si la clave (o el fallback) no existiera en los mensajes,
   * cae al fallback sin provocar un `MISSING_MESSAGE`.
   */
  const translateFooterMessage = (
    code: string | null | undefined,
    fallback: FooterMessageKey,
  ) => {
    if (!code) return null;
    const key = isSubscribeMessageCode(code)
      ? subscribeMessageKeyByCode[code]
      : fallback;
    return t(t.has(key) ? key : fallback);
  };

  const validationMessage = (code: string | undefined) =>
    translateFooterMessage(code, fieldErrorFallback);

  const feedbackMessage = translateFooterMessage(
    state.message,
    actionMessageFallback,
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubscribeInput>({
    resolver: zodResolver(SubscribeSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
    },
  });

  useEffect(() => {
    if (state.success) {
      reset();
    }
  }, [state.success, reset]);

  const onSubmit = (data: SubscribeInput) => {
    const formData = new FormData();
    formData.append("firstName", data.firstName);
    formData.append("lastName", data.lastName);
    formData.append("email", data.email);

    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
      {feedbackMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg p-2.5 text-xs font-medium ${
            state.success
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
              : "bg-destructive/10 text-destructive border border-destructive/20"
          }`}
        >
          {state.success ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedbackMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Input
            placeholder={t("firstNamePlaceholder")}
            {...register("firstName")}
            disabled={isPending}
            className={fieldClassName}
          />
          {errors.firstName && (
            <p className="text-[10px] text-destructive">
              {validationMessage(errors.firstName.message)}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <Input
            placeholder={t("lastNamePlaceholder")}
            {...register("lastName")}
            disabled={isPending}
            className={fieldClassName}
          />
          {errors.lastName && (
            <p className="text-[10px] text-destructive">
              {validationMessage(errors.lastName.message)}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1">
        <Input
          type="email"
          placeholder={t("emailPlaceholder")}
          {...register("email")}
          disabled={isPending}
          className={fieldClassName}
        />
        {errors.email && (
          <p className="text-[10px] text-destructive">
            {validationMessage(errors.email.message)}
          </p>
        )}
      </div>

      <Button
        type="submit"
        disabled={isPending}
        className="w-full bg-footer-hover text-xs font-semibold uppercase tracking-wider text-brand-dark hover:bg-footer-hover/85 focus-visible:border-footer-hover focus-visible:ring-footer-hover/40"
        size="sm"
      >
        {isPending ? (
          <>
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            {t("subscribing")}
          </>
        ) : (
          t("subscribeButton")
        )}
      </Button>
    </form>
  );
}
