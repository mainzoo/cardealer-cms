export const instant = false;

import { getTranslations, setRequestLocale } from "next-intl/server";

interface DashboardPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminDashboardPage({
  params,
}: DashboardPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.dashboard");

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {t("subtitle")}
      </p>
    </section>
  );
}
