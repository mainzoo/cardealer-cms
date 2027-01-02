"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { createClassifiedAction } from "@/app/actions/classified.action";
import type { ClassifiedFormValues } from "@/app/schemas/classified.schema";
import {
  ClassifiedForm,
  type ClassifiedModelOption,
  type ClassifiedOption,
  type ClassifiedVariantOption,
} from "@/components/admin/classifieds/classified-form";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";

export type {
  ClassifiedModelOption,
  ClassifiedOption,
  ClassifiedVariantOption,
};

interface CreateClassifiedDialogProps {
  makes: ClassifiedOption[];
  models: ClassifiedModelOption[];
  variants: ClassifiedVariantOption[];
  locations: ClassifiedOption[];
}

const CURRENT_YEAR = new Date().getFullYear();

const INITIAL_VALUES: ClassifiedFormValues = {
  slug: "",
  title: "",
  description: "",
  vin: "",
  year: CURRENT_YEAR,
  odoReading: 0,
  doors: 4,
  seats: 5,
  price: 0,
  makeId: 0,
  modelId: 0,
  modelVariantId: null,
  locationId: null,
  status: "DRAFT",
  odoUnit: "MILES",
  bodyType: "SEDAN",
  fuelType: "GASOLINE",
  transmission: "AUTOMATIC",
  drivetrain: "FWD",
  color: "BLACK",
  featuresText: "",
};

export function CreateClassifiedDialog({
  makes,
  models,
  variants,
  locations,
}: CreateClassifiedDialogProps) {
  const t = useTranslations("Admin.classifieds");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="admin"
        type="button"
        size="sm"
        className="gap-1.5"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        {t("actions.create")}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent tone="admin"
          side="right"
          className="w-full overflow-y-auto bg-admin-surface text-admin-foreground sm:max-w-2xl lg:max-w-4xl"
        >
          <SheetHeader>
            <SheetTitle>{t("form.title")}</SheetTitle>
            <SheetDescription>{t("form.description")}</SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col px-4 pb-4">
            <ClassifiedForm
              key={open ? "classified-form-open" : "classified-form-closed"}
              mode="create"
              layoutVariant="stacked-end"
              action={createClassifiedAction}
              initialValues={INITIAL_VALUES}
              initialImages={[]}
              makes={makes}
              models={models}
              variants={variants}
              locations={locations}
              onSuccess={() => {
                setOpen(false);
                router.refresh();
              }}
              onCancel={() => setOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
