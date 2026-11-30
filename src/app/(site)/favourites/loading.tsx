import { ClassifiedsSkeletonGrid } from "@/components/shared/classifieds-skeleton-grid";

export default function FavouritesLoading() {
  return (
    <div className="mx-auto flex flex-col gap-6 w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">Your Favourites</h1>
        <p className="text-muted-foreground">Manage your saved vehicles.</p>
      </div>
      <ClassifiedsSkeletonGrid count={8} />
    </div>
  );
}
