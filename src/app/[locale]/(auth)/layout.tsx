import React from "react";
import { setRequestLocale } from "next-intl/server";
import { AuthLayout } from "@/components/layout/auth-layout";

export default async function AuthenticationLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <AuthLayout>{children}</AuthLayout>;
}
