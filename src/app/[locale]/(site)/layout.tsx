import React from "react";
import { setRequestLocale } from "next-intl/server";
import { PublicLayout } from "@/components/layout/public-layout";

export default async function SiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <PublicLayout>{children}</PublicLayout>;
}

