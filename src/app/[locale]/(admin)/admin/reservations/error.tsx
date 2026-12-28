"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface ReservationsErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ReservationsError({
  error,
  reset,
}: ReservationsErrorProps) {
  const t = useTranslations("Admin.reservations");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm"
    >
      <h2 className="text-base font-semibold text-admin-foreground">
        {t("errors.title")}
      </h2>
      <p className="text-muted-foreground">{t("errors.message")}</p>
      {error.digest !== undefined && (
        <p className="text-xs text-muted-foreground">
          {t("errors.digest", { digest: error.digest })}
        </p>
      )}
      <Button variant="admin" type="button" size="sm" onClick={reset}>
        {t("errors.retry")}
      </Button>
    </div>
  );
}
