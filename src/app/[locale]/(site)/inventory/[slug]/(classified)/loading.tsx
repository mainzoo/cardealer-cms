import { CarouselSkeleton } from "@/components/classified/carousel-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function ClassifiedLoading() {
  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          <CarouselSkeleton />
          <div className="flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm">
            <Skeleton className="h-6 w-48" />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
              {Array.from({ length: 9 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 flex flex-col gap-6 sticky top-6">
          <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2 w-full">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-8 w-3/4" />
              </div>
              <Skeleton className="size-10 rounded-full shrink-0" />
            </div>

            <div className="flex items-baseline justify-between border-y py-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-32" />
            </div>

            <div className="flex flex-col gap-3">
              <Skeleton className="h-11 w-full rounded-lg" />
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>

            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
