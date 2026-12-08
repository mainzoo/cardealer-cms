export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { routes } from "@/config/routes";
import { ReserveFlow } from "@/components/reserve/reserve-flow";
import ReserveLoading from "./loading";

interface ReservePageProps {
  params: Promise<{ locale: string; slug: string }>;
}

async function ReserveContent({
  slug,
  locale,
}: {
  slug: string;
  locale: string;
}) {
  await connection();

  const classified = await prisma.classified.findUnique({
    where: { slug },
    select: {
      slug: true,
      title: true,
      year: true,
      price: true,
      status: true,
      make: { select: { name: true } },
      model: { select: { name: true } },
    },
  });

  if (!classified) {
    notFound();
  }

  if (classified.status !== "LIVE") {
    redirect({
      href: `${routes.singleClassified(slug)}/not-available`,
      locale,
    });
  }

  const title =
    classified.title ??
    `${classified.year} ${classified.make.name} ${classified.model.name}`;

  return (
    <ReserveFlow
      classified={{
        slug: classified.slug,
        title,
        price: classified.price,
      }}
    />
  );
}

export default async function ReservePage({ params }: ReservePageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  return (
    <Suspense fallback={<ReserveLoading />}>
      <ReserveContent slug={slug} locale={locale} />
    </Suspense>
  );
}
