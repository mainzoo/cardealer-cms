import React, { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FormHeader } from "@/components/reserve/form-header";

export default async function ReserveLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Reserve");

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-8 px-4 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-inventory-foreground">
          {t("title")}
        </h1>
        <p className="text-inventory-foreground/80">{t("subtitle")}</p>
      </div>

      <Suspense
        fallback={
          <div className="h-16 animate-pulse rounded-2xl border border-inventory-border bg-inventory" />
        }
      >
        <FormHeader />
      </Suspense>

      {children}
    </div>
  );
}
