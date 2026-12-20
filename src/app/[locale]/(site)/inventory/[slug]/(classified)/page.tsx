export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { getSourceId } from "@/lib/source-id";
import { getValidFavouriteIds } from "@/lib/favourites";
import { routes } from "@/config/routes";
import { Favourites } from "@/config/types";
import { ClassifiedView } from "@/components/classified/classified-view";
import ClassifiedLoading from "./loading";

interface ClassifiedPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

const fetchClassifiedData = async (slug: string) => {
  return prisma.classified.findUnique({
    where: { slug },
    include: {
      make: true,
      model: true,
      modelVariant: true,
      location: true,
      images: {
        orderBy: [{ isMain: "desc" }, { id: "asc" }],
      },
    },
  });
};

async function ClassifiedContent({ slug, locale }: { slug: string; locale: string }) {
  await connection();

  const [classified, sourceId] = await Promise.all([
    fetchClassifiedData(slug),
    getSourceId(),
  ]);

  if (!classified) {
    notFound();
  }

  if (classified.status !== "LIVE") {
    redirect({ href: `${routes.singleClassified(slug)}/not-available`, locale });
  }

  const validIds = sourceId ? await getValidFavouriteIds(sourceId) : [];
  const favourites: Favourites = { ids: validIds };

  return <ClassifiedView classified={classified} favourites={favourites} />;
}

export default async function ClassifiedPage({ params }: ClassifiedPageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <Suspense fallback={<ClassifiedLoading />}>
        <ClassifiedContent slug={slug} locale={locale} />
      </Suspense>
    </div>
  );
}
