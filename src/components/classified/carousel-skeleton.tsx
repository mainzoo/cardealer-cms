import { Skeleton } from "@/components/ui/skeleton";

export function CarouselSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="aspect-[16/10] w-full rounded-xl" />
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[16/10] w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
