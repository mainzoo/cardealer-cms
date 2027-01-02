export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { routes } from "@/config/routes";
import { routing } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";

interface SettingsPageProps {
  params: Promise<{ locale: string }>;
}

function SettingsSkeleton() {
  return (
    <div aria-hidden="true" className="grid animate-pulse gap-4 md:grid-cols-2">
      <div className="h-64 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-64 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-64 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-48 rounded-xl border border-admin-border bg-admin-surface md:col-span-2" />
    </div>
  );
}

/**
 * Diagnóstico de solo lectura: sedes activas, locales soportados y reglas
 * operativas vigentes. No expone formularios sin efecto; las preferencias
 * editables se añadirán cuando exista persistencia real para ellas.
 */
async function SettingsContent() {
  const t = await getTranslations("Admin.settings");

  await connection();

  const [locations, makes, models, variants] = await Promise.all([
    prisma.location.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
        country: true,
        timezone: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.make.count(),
    prisma.model.count(),
    prisma.modelVariant.count(),
  ]);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("locations.title")}</CardTitle>
          <CardDescription>{t("locations.description")}</CardDescription>
          <CardAction>
            <Link
              href={routes.admin.settingsLocations}
              className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
            >
              {t("locations.manage")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          {locations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("locations.empty")}
            </p>
          ) : (
            <>
              <p className="mb-2 text-xs text-muted-foreground">
                {t("locations.count", { count: locations.length })}
              </p>
              <ul className="flex flex-col divide-y divide-border">
                {locations.map((location) => (
                  <li
                    key={location.id}
                    className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0"
                  >
                    <span className="text-sm font-medium text-admin-foreground">
                      {location.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {location.city}, {location.state} · {location.country}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {location.timezone ?? t("values.noTimezone")}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("taxonomy.title")}</CardTitle>
          <CardDescription>{t("taxonomy.description")}</CardDescription>
          <CardAction>
            <Link
              href={routes.admin.settingsTaxonomy}
              className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
            >
              {t("taxonomy.manage")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-3 gap-3">
            {[
              { key: "makes", label: t("taxonomy.counts.makes"), value: makes },
              { key: "models", label: t("taxonomy.counts.models"), value: models },
              {
                key: "variants",
                label: t("taxonomy.counts.variants"),
                value: variants,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="rounded-lg border border-admin-border px-3 py-2"
              >
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className="text-lg font-semibold tabular-nums text-admin-foreground">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("appearance.title")}</CardTitle>
          <CardDescription>{t("appearance.description")}</CardDescription>
          <CardAction>
            <Link
              href={routes.admin.settingsAppearance}
              className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
            >
              {t("appearance.manage")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-4 rounded-full border border-admin-border bg-brand-primary"
            />
            <span
              aria-hidden="true"
              className="size-4 rounded-full border border-admin-border bg-brand-secondary"
            />
            <span>{t("appearance.preview")}</span>
          </div>
        </CardContent>
      </Card>

      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("locales.title")}</CardTitle>
          <CardDescription>{t("locales.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {routing.locales.map((locale) => {
              const isDefault = locale === routing.defaultLocale;

              return (
                <li
                  key={locale}
                  className="flex items-center justify-between rounded-lg border border-admin-border px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-sm text-admin-foreground">
                    <span className="font-mono text-xs uppercase text-muted-foreground">
                      {locale}
                    </span>
                    {t(`locales.${locale}`)}
                  </span>
                  {isDefault && (
                    <span className="rounded-full bg-admin-nav-active/10 px-2 py-0.5 text-[11px] font-semibold text-admin-accent-ink">
                      {t("locales.default")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <Card variant="admin" className="md:col-span-2">
        <CardHeader>
          <CardTitle>{t("rules.title")}</CardTitle>
          <CardDescription>{t("rules.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-admin-foreground">
            <li>{t("rules.soldGuard")}</li>
            <li>{t("rules.saleClosing")}</li>
            <li>{t("rules.utcStorage")}</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function AdminSettingsPage({
  params,
}: SettingsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.settings");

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

      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </section>
  );
}
