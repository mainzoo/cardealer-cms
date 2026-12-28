"use client";

import { useState, useTransition } from "react";
import type { LocationPhone } from "@/config/types";
import { LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createLocationAction,
  updateLocationAction,
  type LocationActionState,
} from "@/app/actions/location.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";

export interface LocationFormLocation {
  id: number;
  name: string;
  slug: string;
  address: string;
  city: string;
  state: string;
  zipCode: string | null;
  country: string;
  phones: LocationPhone[];
  businessHours: string | null;
  email: string | null;
  timezone: string | null;
  latitude: number | null;
  longitude: number | null;
}

interface PhoneDraft extends LocationPhone {
  key: string;
}

interface LocationFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  location: LocationFormLocation | null;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function newPhone(isPrimary: boolean): PhoneDraft {
  return {
    key: crypto.randomUUID(),
    label: "",
    number: "",
    isWhatsapp: false,
    isPrimary,
  };
}
export function LocationFormSheet({
  open,
  onOpenChange,
  mode,
  location,
}: LocationFormSheetProps) {
  const t = useTranslations("Admin.settings.locations");
  const router = useRouter();
  const [name, setName] = useState(location?.name ?? "");
  const [slug, setSlug] = useState(location?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [address, setAddress] = useState(location?.address ?? "");
  const [city, setCity] = useState(location?.city ?? "");
  const [state, setState] = useState(location?.state ?? "");
  const [zipCode, setZipCode] = useState(location?.zipCode ?? "");
  const [country, setCountry] = useState(location?.country ?? "US");
  const [businessHours, setBusinessHours] = useState(
    location?.businessHours ?? "",
  );
  const [email, setEmail] = useState(location?.email ?? "");
  const [timezone, setTimezone] = useState(location?.timezone ?? "");
  const [latitude, setLatitude] = useState(
    location?.latitude === null || location?.latitude === undefined
      ? ""
      : String(location.latitude),
  );
  const [longitude, setLongitude] = useState(
    location?.longitude === null || location?.longitude === undefined
      ? ""
      : String(location.longitude),
  );
  const [phones, setPhones] = useState<PhoneDraft[]>(() => {
    const parsed = location?.phones ?? [];
    return parsed.length > 0
      ? parsed.map((phone) => ({ ...phone, key: crypto.randomUUID() }))
      : [newPhone(true)];
  });
  const [stateResult, setStateResult] = useState<LocationActionState | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const errorMessage = (): string | null => {
    if (stateResult === null || stateResult.success) return null;

    switch (stateResult.message) {
      case "DUPLICATE_SLUG":
        return t("form.errors.DUPLICATE_SLUG");
      case "UNAUTHORIZED":
        return t("form.errors.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("form.errors.FORBIDDEN");
      case "NOT_FOUND":
        return t("form.errors.NOT_FOUND");
      case "INVALID_INPUT":
        return t("form.errors.INVALID_INPUT");
      case "CONFLICT":
        return t("form.errors.CONFLICT");
      case "ERROR":
      default:
        return t("form.errors.ERROR");
    }
  };

  const updatePhone = (key: string, patch: Partial<PhoneDraft>) => {
    setPhones((current) =>
      current.map((phone) =>
        phone.key === key ? { ...phone, ...patch } : phone,
      ),
    );
  };

  const setPrimaryPhone = (key: string) => {
    setPhones((current) =>
      current.map((phone) => ({
        ...phone,
        isPrimary: phone.key === key,
      })),
    );
  };

  const addPhone = () => {
    setPhones((current) =>
      current.length >= 5 ? current : [...current, newPhone(false)],
    );
  };

  const removePhone = (key: string) => {
    setPhones((current) => {
      if (current.length <= 1) return current;
      const next = current.filter((phone) => phone.key !== key);
      if (!next.some((phone) => phone.isPrimary) && next[0]) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    setStateResult(null);

    const filledPhones = phones.filter(
      (phone) => phone.label.trim() !== "" || phone.number.trim() !== "",
    );

    const formData = new FormData();
    if (location) formData.append("id", String(location.id));
    formData.append("name", name);
    formData.append("slug", slug);
    formData.append("address", address);
    formData.append("city", city);
    formData.append("state", state);
    formData.append("zipCode", zipCode);
    formData.append("country", country);
    formData.append(
      "phones",
      JSON.stringify(
        filledPhones.map(({ label, number, isWhatsapp, isPrimary }) => ({
          label: label.trim() === "" ? t("form.phones.primary") : label,
          number,
          isWhatsapp,
          isPrimary,
        })),
      ),
    );
    formData.append("businessHours", businessHours);
    formData.append("email", email);
    formData.append("timezone", timezone);
    formData.append("latitude", latitude);
    formData.append("longitude", longitude);

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createLocationAction(formData)
          : await updateLocationAction(formData);

      setStateResult(result);

      if (result.success) {
        router.refresh();
        onOpenChange(false);
      }
    });
  };

  const error = errorMessage();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent tone="admin" className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {mode === "create" ? t("form.createTitle") : t("form.editTitle")}
          </SheetTitle>
          <SheetDescription>
            {mode === "create"
              ? t("form.createDescription")
              : t("form.editDescription")}
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={submit}
          noValidate
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("form.fields.name")} htmlFor="location-name">
              <Input tone="admin"
                id="location-name"
                value={name}
                maxLength={120}
                disabled={isPending}
                onChange={(event) => {
                  const next = event.target.value;
                  setName(next);
                  if (mode === "create" && !slugTouched) {
                    setSlug(slugify(next));
                  }
                }}
              />
            </Field>
            <Field label={t("form.fields.slug")} htmlFor="location-slug">
              <Input tone="admin"
                id="location-slug"
                value={slug}
                maxLength={120}
                disabled={isPending}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(event.target.value.toLowerCase());
                }}
              />
            </Field>
          </div>
          <Field label={t("form.fields.address")} htmlFor="location-address">
            <Input tone="admin"
              id="location-address"
              value={address}
              maxLength={200}
              disabled={isPending}
              onChange={(event) => setAddress(event.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={t("form.fields.city")} htmlFor="location-city">
              <Input tone="admin"
                id="location-city"
                value={city}
                maxLength={100}
                disabled={isPending}
                onChange={(event) => setCity(event.target.value)}
              />
            </Field>
            <Field label={t("form.fields.state")} htmlFor="location-state">
              <Input tone="admin"
                id="location-state"
                value={state}
                maxLength={100}
                disabled={isPending}
                onChange={(event) => setState(event.target.value)}
              />
            </Field>
            <Field label={t("form.fields.zipCode")} htmlFor="location-zip">
              <Input tone="admin"
                id="location-zip"
                value={zipCode}
                maxLength={20}
                disabled={isPending}
                onChange={(event) => setZipCode(event.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("form.fields.country")} htmlFor="location-country">
              <Input tone="admin"
                id="location-country"
                value={country}
                maxLength={2}
                disabled={isPending}
                onChange={(event) => setCountry(event.target.value.toUpperCase())}
              />
            </Field>
            <Field label={t("form.fields.timezone")} htmlFor="location-timezone">
              <Input tone="admin"
                id="location-timezone"
                value={timezone}
                maxLength={100}
                disabled={isPending}
                onChange={(event) => setTimezone(event.target.value)}
              />
            </Field>
          </div>
          <Field label={t("form.fields.email")} htmlFor="location-email">
            <Input tone="admin"
              id="location-email"
              type="email"
              value={email}
              maxLength={200}
              disabled={isPending}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field label={t("form.fields.businessHours")} htmlFor="location-hours">
            <Input tone="admin"
              id="location-hours"
              value={businessHours}
              maxLength={500}
              disabled={isPending}
              onChange={(event) => setBusinessHours(event.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("form.fields.latitude")} htmlFor="location-latitude">
              <Input tone="admin"
                id="location-latitude"
                type="number"
                step="any"
                value={latitude}
                disabled={isPending}
                onChange={(event) => setLatitude(event.target.value)}
              />
            </Field>
            <Field label={t("form.fields.longitude")} htmlFor="location-longitude">
              <Input tone="admin"
                id="location-longitude"
                type="number"
                step="any"
                value={longitude}
                disabled={isPending}
                onChange={(event) => setLongitude(event.target.value)}
              />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-semibold text-admin-foreground">
              {t("form.phones.title")}
            </legend>
            <p className="text-[11px] text-muted-foreground">
              {t("form.phones.hint")}
            </p>
            {phones.map((phone, index) => (
              <div
                key={phone.key}
                className="flex flex-col gap-2 rounded-lg border border-admin-border p-2.5"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input tone="admin"
                    value={phone.label}
                    maxLength={80}
                    disabled={isPending}
                    placeholder={t("form.phones.label")}
                    aria-label={t("form.phones.label")}
                    onChange={(event) =>
                      updatePhone(phone.key, { label: event.target.value })
                    }
                  />
                  <Input tone="admin"
                    value={phone.number}
                    maxLength={30}
                    disabled={isPending}
                    placeholder={t("form.phones.number")}
                    aria-label={t("form.phones.number")}
                    onChange={(event) =>
                      updatePhone(phone.key, { number: event.target.value })
                    }
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="location-primary-phone"
                      checked={phone.isPrimary}
                      disabled={isPending}
                      onChange={() => setPrimaryPhone(phone.key)}
                      className="size-3.5 accent-admin-action"
                    />
                    {t("form.phones.primary")}
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={phone.isWhatsapp}
                      disabled={isPending}
                      onChange={(event) =>
                        updatePhone(phone.key, {
                          isWhatsapp: event.target.checked,
                        })
                      }
                      className="size-3.5 accent-admin-action"
                    />
                    {t("form.phones.whatsapp")}
                  </label>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="admin-ghost"
                    disabled={isPending || phones.length <= 1}
                    aria-label={t("form.phones.remove", { index: index + 1 })}
                    onClick={() => removePhone(phone.key)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="xs"
              variant="admin-outline"
              disabled={isPending || phones.length >= 5}
              className="self-start border-admin-border"
              onClick={addPhone}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {t("form.phones.add")}
            </Button>
          </fieldset>
          {error !== null && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <SheetFooter className="px-0">
            <Button
              type="button"
              variant="admin-outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {t("form.cancel")}
            </Button>
            <Button variant="admin" type="submit" disabled={isPending} className="gap-1.5">
              {isPending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {isPending
                ? t("form.saving")
                : mode === "create"
                  ? t("form.create")
                  : t("form.save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  );
}
