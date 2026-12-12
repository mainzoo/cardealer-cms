"use client";

import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/actions/sign-out.action";

function SignOutSubmitButton() {
  const t = useTranslations("Auth.account");
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      disabled={pending}
      aria-busy={pending}
      className="gap-1.5 text-current hover:bg-foreground/10 dark:hover:bg-foreground/10"
    >
      {pending ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">
        {pending ? t("signingOut") : t("signOut")}
      </span>
      <span className="sr-only sm:hidden">
        {pending ? t("signingOut") : t("signOut")}
      </span>
    </Button>
  );
}

/**
 * Formulario de cierre de sesión.
 *
 * `useFormStatus` debe leer el estado desde dentro del propio `<form>`, por eso
 * el botón vive en un subcomponente. `locale` viaja como campo oculto para que
 * la redirección del server action sea localizada.
 */
export function SignOutForm() {
  const locale = useLocale();

  return (
    <form action={signOutAction} className="inline-flex">
      <input type="hidden" name="locale" value={locale} />
      <SignOutSubmitButton />
    </form>
  );
}
