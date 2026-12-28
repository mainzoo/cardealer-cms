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
          className="group relative overflow-hidden rounded-xl border border-inventory-border bg-inventory text-inventory-foreground shadow-sm flex flex-col justify-between min-w-0 p-0 gap-0"
        >
          <div className="relative min-w-0">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-brand-light-muted dark:bg-brand-dark-soft">
              <Skeleton className="h-full w-full rounded-none" />
            </div>
            <div className="p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-5 w-full mt-1" />
              <div className="flex flex-col gap-1 mt-1">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          </div>

          <div className="p-4 pt-0 border-t border-inventory-border mt-2 flex flex-col gap-3">
            <ul className="grid grid-cols-2 gap-2 pt-3">
              <li className="flex items-center gap-1.5">
                <Skeleton className="size-4 rounded-full shrink-0" />
                <Skeleton className="h-3 w-full" />
              </li>
              <li className="flex items-center gap-1.5">
                <Skeleton className="size-4 rounded-full shrink-0" />
                <Skeleton className="h-3 w-full" />
              </li>
              <li className="flex items-center gap-1.5">
                <Skeleton className="size-4 rounded-full shrink-0" />
                <Skeleton className="h-3 w-full" />
              </li>
              <li className="flex items-center gap-1.5">
                <Skeleton className="size-4 rounded-full shrink-0" />
                <Skeleton className="h-3 w-full" />
              </li>
            </ul>

            <div className="mt-2 flex flex-col lg:flex-row w-full">
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

