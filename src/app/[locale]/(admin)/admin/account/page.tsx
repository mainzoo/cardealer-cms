export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AccountEmailForm } from "@/components/admin/account/account-email-form";
import { AccountPasswordForm } from "@/components/admin/account/account-password-form";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { routes } from "@/config/routes";
import { Link, redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";

interface AccountPageProps {
  params: Promise<{ locale: string }>;
}

function AccountSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid animate-pulse gap-4 lg:grid-cols-2"
    >
      <div className="h-40 rounded-xl border border-admin-border bg-admin-surface lg:col-span-2" />
      <div className="h-72 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-72 rounded-xl border border-admin-border bg-admin-surface" />
    </div>
  );
}

async function AccountContent({ locale }: { locale: Locale }) {
  await connection();
  const t = await getTranslations("Admin.account");

  const authorization = await getAuthorization();

  if (authorization.status === "UNAUTHENTICATED") {
    redirect({ href: routes.signIn, locale });
    throw new Error("[auth] Unreachable account sign-in redirect");
  }

  if (authorization.status === "PENDING_2FA") {
    redirect({ href: routes.challenge, locale });
    throw new Error("[auth] Unreachable account challenge redirect");
  }

  if (authorization.status === "FORBIDDEN") {
    redirect({ href: routes.accessDenied, locale });
    throw new Error("[auth] Unreachable account forbidden redirect");
  }

  const user = await prisma.user.findUnique({
    where: { id: authorization.actor.userId },
    // Solo campos presentables: `hashPassword` nunca se selecciona aquí.
    select: { id: true, email: true, role: true, locationId: true },
  });

  if (!user) notFound();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card variant="admin" className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("summary.title")}</CardTitle>
          <CardDescription>{t("summary.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1 rounded-lg border border-admin-border px-3 py-2">
              <dt className="text-xs text-muted-foreground">
                {t("summary.email")}
              </dt>
              <dd className="font-mono text-sm break-all text-admin-foreground">
                {user.email}
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-lg border border-admin-border px-3 py-2">
              <dt className="text-xs text-muted-foreground">
                {t("summary.role")}
              </dt>
              <dd>
                <Badge variant="admin">{t(`summary.roles.${user.role}`)}</Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-lg border border-admin-border px-3 py-2">
              <dt className="text-xs text-muted-foreground">
                {t("summary.location")}
              </dt>
              <dd className="font-mono text-sm tabular-nums text-admin-foreground">
                {user.locationId === null
                  ? t("summary.noLocation")
                  : `#${user.locationId}`}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("email.title")}</CardTitle>
          <CardDescription>{t("email.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <AccountEmailForm currentEmail={user.email} />
        </CardContent>
      </Card>

      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("password.title")}</CardTitle>
          <CardDescription>{t("password.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <AccountPasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}

export default async function AdminAccountPage({ params }: AccountPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const activeLocale: Locale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const t = await getTranslations("Admin.account");

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <Breadcrumb aria-label={t("breadcrumb.label")}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={routes.admin.dashboard} />}>
                {t("breadcrumb.admin")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t("breadcrumb.current")}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-2xl font-extrabold tracking-tight text-admin-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent locale={activeLocale} />
      </Suspense>
    </section>
  );
}

