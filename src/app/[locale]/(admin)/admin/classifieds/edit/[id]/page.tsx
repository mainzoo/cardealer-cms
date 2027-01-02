export const instant = false;

import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { updateClassifiedAction } from "@/app/actions/classified.action";
import type { ClassifiedFormValues } from "@/app/schemas/classified.schema";
import { ClassifiedForm } from "@/components/admin/classifieds/classified-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";

interface EditClassifiedPageProps {
  params: Promise<{ locale: string; id: string }>;
}

function EditClassifiedSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="h-96 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-12 w-40 self-end rounded-lg bg-admin-hover-soft" />
    </div>
  );
}

function parseId(value: string): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }

  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

async function EditClassifiedContent({ id: rawId }: { id: string }) {
  const t = await getTranslations("Admin.classifieds");

  await connection();

  const id = parseId(rawId);

  if (id === null) {
    notFound();
  }

  const [classified, makes, models, variants, locations] = await Promise.all([
    prisma.classified.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        vin: true,
        year: true,
        odoReading: true,
        doors: true,
        seats: true,
        price: true,
        makeId: true,
        modelId: true,
        modelVariantId: true,
        locationId: true,
        status: true,
        odoUnit: true,
        bodyType: true,
        fuelType: true,
        transmission: true,
        drivetrain: true,
        color: true,
        features: true,
        images: {
          orderBy: [{ isMain: "desc" }, { id: "asc" }],
          select: { id: true, src: true, alt: true },
        },
      },
    }),
    prisma.make.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.model.findMany({
      select: { id: true, name: true, makeId: true },
      orderBy: { name: "asc" },
    }),
    prisma.modelVariant.findMany({
      select: { id: true, name: true, modelId: true },
      orderBy: { name: "asc" },
    }),
    prisma.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!classified) {
    notFound();
  }

  if (classified.status === "SOLD") {
    return (
      <Card variant="admin">
        <CardHeader>
          <CardTitle>{t("edit.soldTitle")}</CardTitle>
          <CardDescription>{t("edit.soldDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href={routes.admin.classifieds}
            className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
          >
            {t("edit.backToList")}
          </Link>
        </CardContent>
      </Card>
    );
  }

  const initialValues: ClassifiedFormValues = {
    slug: classified.slug,
    title: classified.title ?? "",
    description: classified.description ?? "",
    vin: classified.vin ?? "",
    year: classified.year,
    odoReading: classified.odoReading,
    doors: classified.doors,
    seats: classified.seats,
    price: classified.price,
    makeId: classified.makeId,
    modelId: classified.modelId,
    modelVariantId: classified.modelVariantId,
    locationId: classified.locationId,
    status: classified.status,
    odoUnit: classified.odoUnit,
    bodyType: classified.bodyType,
    fuelType: classified.fuelType,
    transmission: classified.transmission,
    drivetrain: classified.drivetrain,
    color: classified.color,
    featuresText: classified.features.join(", "),
  };

  return (
    <Card variant="admin">
      <CardHeader>
        <CardTitle>{t("edit.title")}</CardTitle>
        <CardDescription>{t("edit.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ClassifiedForm
          mode="edit"
          layoutVariant="split"
          action={updateClassifiedAction}
          recordId={classified.id}
          initialValues={initialValues}
          initialImages={classified.images}
          makes={makes}
          models={models}
          variants={variants}
          locations={locations}
          redirectTo={routes.admin.classifieds}
        />
      </CardContent>
    </Card>
  );
}

export default async function AdminEditClassifiedPage({
  params,
}: EditClassifiedPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.classifieds");

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-admin-foreground sm:text-3xl">
            {t("edit.title")}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("edit.subtitle")}
          </p>
        </div>
        <Link
          href={routes.admin.classifieds}
          className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
        >
          {t("edit.backToList")}
        </Link>
      </div>

      <Suspense fallback={<EditClassifiedSkeleton />}>
        <EditClassifiedContent id={id} />
      </Suspense>
    </section>
  );
}
