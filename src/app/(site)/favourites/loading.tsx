import { ClassifiedsSkeletonGrid } from "@/components/shared/classifieds-skeleton-grid";

export default function FavouritesLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">Your Favourites</h1>
        <p className="text-muted-foreground">Manage your saved vehicles.</p>
      </div>
      <ClassifiedsSkeletonGrid count={8} />
    </div>
  );
}
