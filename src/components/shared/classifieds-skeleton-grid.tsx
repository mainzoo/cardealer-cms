import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface ClassifiedsSkeletonGridProps {
  count?: number;
  className?: string;
}

export function ClassifiedsSkeletonGrid({
  count = 8,
  className = "grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
}: ClassifiedsSkeletonGridProps) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, index) => index + 1).map((id) => (
        <Card
          key={id}
          className="overflow-hidden border border-border/60 bg-card"
        >
          <Skeleton className="aspect-[16/10] w-full rounded-none" />
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
