"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { LocationFormSheet } from "@/components/admin/settings/locations/location-form-sheet";
import { Button } from "@/components/ui/button";

export function LocationCreateButton() {
  const t = useTranslations("Admin.settings.locations");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="admin" type="button" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Plus className="size-4" aria-hidden="true" />
        {t("create")}
      </Button>
      {open && (
        <LocationFormSheet
          open
          mode="create"
          location={null}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
