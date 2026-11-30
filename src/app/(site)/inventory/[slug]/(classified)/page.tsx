import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis-store";
import { getSourceId } from "@/lib/source-id";
import { routes } from "@/config/routes";
import { Favourites } from "@/config/types";
import { ClassifiedView } from "@/components/classified/classified-view";
import ClassifiedLoading from "./loading";

interface ClassifiedPageProps {
  params: Promise<{ slug: string }>;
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
        orderBy: { isMain: "desc" },
      },
    },
  });
};

async function ClassifiedContent({ slug }: { slug: string }) {
  await connection();

  const [classified, sourceId] = await Promise.all([
    fetchClassifiedData(slug),
    getSourceId(),
  ]);

  if (!classified) {
    notFound();
  }

  if (classified.status !== "LIVE") {
    redirect(`${routes.singleClassified(slug)}/not-available`);
  }

  const members = sourceId ? await redis.smembers(sourceId) : [];
  const favourites: Favourites = { ids: members.map(Number) };

  return <ClassifiedView classified={classified} favourites={favourites} />;
}

export default async function ClassifiedPage({ params }: ClassifiedPageProps) {
  const { slug } = await params;

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <Suspense fallback={<ClassifiedLoading />}>
        <ClassifiedContent slug={slug} />
      </Suspense>
    </div>
  );
}
