export const instant = false;

import { EndButtons } from "@/components/shared/end-buttons";
import { AlertCircle } from "lucide-react";

export default function NotAvailablePage() {
  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <div className="flex flex-col items-center justify-center gap-6 py-16 px-4 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <AlertCircle className="size-10" />
        </div>
        <div className="flex flex-col gap-2 max-w-md">
          <h1 className="text-3xl font-extrabold tracking-tight">Vehicle Not Available</h1>
          <p className="text-muted-foreground text-sm">
            Sorry, that vehicle is no longer available or has been sold. Browse our active inventory to find similar vehicles.
          </p>
        </div>
        <EndButtons />
      </div>
    </div>
  );
}

