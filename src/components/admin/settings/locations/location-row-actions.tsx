"use client";

import { useState, useTransition } from "react";
import { ChevronDown, MoreHorizontal, Pencil, Power } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateLocationStatusAction,
  type LocationActionState,
} from "@/app/actions/location.action";
import {
  LocationFormSheet,
  type LocationFormLocation,
} from "@/components/admin/settings/locations/location-form-sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";

export interface LocationRowData extends LocationFormLocation {
  isActive: boolean;
  classifiedsCount: number;
  reservationsCount: number;
  primaryPhone: string | null;
}

interface LocationRowActionsProps {
  location: LocationRowData;
}

export function LocationRowActions({ location }: LocationRowActionsProps) {
  const t = useTranslations("Admin.settings.locations");
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [feedback, setFeedback] = useState<LocationActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggleStatus = () => {
    if (isPending) return;

    if (location.isActive) {
      const confirmed = window.confirm(
        location.classifiedsCount > 0 || location.reservationsCount > 0
          ? t("actions.confirmDeactivate", {
              classifieds: location.classifiedsCount,
              reservations: location.reservationsCount,
            })
          : t("actions.confirmDeactivateEmpty", { name: location.name }),
      );

      if (!confirmed) return;
    }

    setFeedback(null);

    const formData = new FormData();
    formData.append("id", String(location.id));
    formData.append("isActive", String(!location.isActive));

    startTransition(async () => {
      const result = await updateLocationStatusAction(formData);
      setFeedback(result);

      if (result.success) router.refresh();
    });
  };

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <div aria-busy={isPending}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant="admin-outline"
                disabled={isPending}
                aria-label={t("actions.label", { name: location.name })}
                className="gap-1.5 border-admin-border"
              />
            }
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
            {t("actions.menuLabel")}
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent tone="admin" align="end" className="z-50 min-w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {t("actions.current")}:{" "}
                {location.isActive ? t("status.active") : t("status.inactive")}
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" aria-hidden="true" />
                {t("actions.edit")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={toggleStatus}>
                <Power className="size-4" aria-hidden="true" />
                {location.isActive
                  ? t("actions.setInactive")
                  : t("actions.setActive")}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editOpen && (
        <LocationFormSheet
          open
          mode="edit"
          location={location}
          onOpenChange={setEditOpen}
        />
      )}

      {isPending ? (
        <p role="status" aria-live="polite" className="text-[11px] text-muted-foreground">
          {t("actions.saving")}
        </p>
      ) : feedback !== null ? (
        <p
          role={feedback.success ? "status" : "alert"}
          className={
            feedback.success
              ? "text-[11px] text-muted-foreground"
              : "text-[11px] text-destructive"
          }
        >
          {feedback.success
            ? t("actions.statusUpdated")
            : t(`errors.${feedback.message}`)}
        </p>
      ) : null}
    </div>
  );
}
