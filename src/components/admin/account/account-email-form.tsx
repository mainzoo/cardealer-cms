"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateUserEmailAction,
  type UserAccountActionState,
} from "@/app/actions/user-account.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";

interface AccountEmailFormProps {
  currentEmail: string;
}

export function AccountEmailForm({ currentEmail }: AccountEmailFormProps) {
  const t = useTranslations("Admin.account");
  const router = useRouter();
  const [email, setEmail] = useState(currentEmail);
  const [currentPassword, setCurrentPassword] = useState("");
  const [feedback, setFeedback] = useState<UserAccountActionState | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  const [lastCurrentEmail, setLastCurrentEmail] = useState(currentEmail);

  // Tras un `router.refresh()` el servidor devuelve el email normalizado.
  // Ajuste en render (patrón admitido) para no usar setState dentro de effects.
  if (currentEmail !== lastCurrentEmail) {
    setLastCurrentEmail(currentEmail);
    setEmail(currentEmail);
  }

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    setFeedback(null);

    const formData = new FormData();
    formData.append("email", email);
    formData.append("currentPassword", currentPassword);

    startTransition(async () => {
      const result = await updateUserEmailAction(formData);
      setFeedback(result);

      if (result.success) {
        setCurrentPassword("");
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">
          {t("email.current")}
        </span>
        <span className="font-mono text-sm text-admin-foreground">
          {currentEmail}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="account-email"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("email.new")}
        </label>
        <Input tone="admin"
          id="account-email"
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          value={email}
          disabled={isPending}
          placeholder={t("email.newPlaceholder")}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="account-email-current-password"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("email.currentPassword")}
        </label>
        <Input tone="admin"
          id="account-email-current-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={currentPassword}
          disabled={isPending}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <p className="text-[11px] text-muted-foreground">
          {t("email.currentPasswordHint")}
        </p>
      </div>

      {feedback !== null && (
        <p
          role={feedback.success ? "status" : "alert"}
          className={
            feedback.success
              ? "rounded-lg border border-admin-accent-ink/30 bg-admin-nav-active/10 px-3 py-2 text-xs font-medium text-admin-accent-ink"
              : "rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
          }
        >
          {feedback.success
            ? t("email.success")
            : t(`errors.${feedback.message}`)}
        </p>
      )}

      <Button variant="admin" type="submit" disabled={isPending} className="gap-1.5 self-start">
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Mail className="size-4" aria-hidden="true" />
        )}
        {isPending ? t("email.saving") : t("email.submit")}
      </Button>
    </form>
  );
}
