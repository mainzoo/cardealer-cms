"use client";

import { useState, useTransition } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  updateUserPasswordAction,
  type UserAccountActionState,
} from "@/app/actions/user-account.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AccountPasswordForm() {
  const t = useTranslations("Admin.account");
  const locale = useLocale();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState<UserAccountActionState | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    const confirmed = window.confirm(t("password.confirmRevocation"));
    if (!confirmed) return;

    setFeedback(null);

    const formData = new FormData();
    formData.append("currentPassword", currentPassword);
    formData.append("newPassword", newPassword);
    formData.append("confirmPassword", confirmPassword);
    formData.append("locale", locale);

    startTransition(async () => {
      const result = await updateUserPasswordAction(formData);
      setFeedback(result);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="account-current-password"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("password.current")}
        </label>
        <Input tone="admin"
          id="account-current-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={currentPassword}
          disabled={isPending}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="account-new-password"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("password.new")}
        </label>
        <Input tone="admin"
          id="account-new-password"
          type="password"
          autoComplete="new-password"
          required
          maxLength={200}
          value={newPassword}
          disabled={isPending}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <p className="text-[11px] text-muted-foreground">
          {t("password.policy")}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="account-confirm-password"
          className="text-xs font-medium text-muted-foreground"
        >
          {t("password.confirm")}
        </label>
        <Input tone="admin"
          id="account-confirm-password"
          type="password"
          autoComplete="new-password"
          required
          maxLength={200}
          value={confirmPassword}
          disabled={isPending}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
      </div>

      <p
        role="note"
        className="rounded-lg border border-admin-border bg-admin-hover-soft/50 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground"
      >
        {t("password.revokeWarning")}
      </p>

      {feedback !== null && !feedback.success && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {t(`errors.${feedback.message}`)}
        </p>
      )}

      <Button variant="admin" type="submit" disabled={isPending} className="gap-1.5 self-start">
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <KeyRound className="size-4" aria-hidden="true" />
        )}
        {isPending ? t("password.saving") : t("password.submit")}
      </Button>
    </form>
  );
}
