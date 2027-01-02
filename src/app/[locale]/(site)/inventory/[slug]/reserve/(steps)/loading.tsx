import { Skeleton } from "@/components/ui/skeleton";

export default function ReserveLoading() {
  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-inventory-border bg-inventory p-6 shadow-sm md:p-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="flex items-center justify-between border-t border-inventory-border pt-4">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-36" />
      </div>
    </div>
  );
}
