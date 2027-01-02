"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createMakeAction,
  createModelAction,
  createModelVariantAction,
  updateMakeAction,
  updateModelAction,
  updateModelVariantAction,
  type TaxonomyActionState,
} from "@/app/actions/taxonomy.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";

const NAME_MAX_LENGTH = 120;
const IMAGE_MAX_LENGTH = 2048;
const YEAR_MIN = 1900;
const YEAR_MAX = 2100;

export type TaxonomyKind = "make" | "model" | "variant";

export interface TaxonomyMakeOption {
  id: number;
  name: string;
}

export interface TaxonomyModelOption {
  id: number;
  name: string;
  makeId: number;
  makeName: string;
}

export type TaxonomyFormRecord =
  | { kind: "make"; id: number; name: string; image: string }
  | { kind: "model"; id: number; name: string; makeId: number }
  | {
      kind: "variant";
      id: number;
      name: string;
      modelId: number;
      yearStart: number;
      yearEnd: number;
    };

interface TaxonomyFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: TaxonomyKind;
  mode: "create" | "edit";
  record: TaxonomyFormRecord | null;
  makeOptions: TaxonomyMakeOption[];
  modelOptions: TaxonomyModelOption[];
}

function recordMakeId(record: TaxonomyFormRecord | null): number | null {
  return record !== null && record.kind === "model" ? record.makeId : null;
}

function recordModelId(record: TaxonomyFormRecord | null): number | null {
  return record !== null && record.kind === "variant" ? record.modelId : null;
}

function groupModelsByMake(
  modelOptions: TaxonomyModelOption[],
): { makeName: string; models: TaxonomyModelOption[] }[] {
  const groups: { makeName: string; models: TaxonomyModelOption[] }[] = [];

  for (const option of modelOptions) {
    const group = groups.find((item) => item.makeName === option.makeName);

    if (group) group.models.push(option);
    else groups.push({ makeName: option.makeName, models: [option] });
  }

  return groups;
}

export function TaxonomyFormSheet({
  open,
  onOpenChange,
  kind,
  mode,
  record,
  makeOptions,
  modelOptions,
}: TaxonomyFormSheetProps) {
  const t = useTranslations("Admin.settings.taxonomy");
  const router = useRouter();
  const [name, setName] = useState(record?.name ?? "");
  const [image, setImage] = useState(
    record !== null && record.kind === "make" ? record.image : "",
  );
  const [makeId, setMakeId] = useState<number | null>(recordMakeId(record));
  const [modelId, setModelId] = useState<number | null>(
    recordModelId(record),
  );
  const [yearStart, setYearStart] = useState(
    record !== null && record.kind === "variant" ? String(record.yearStart) : "",
  );
  const [yearEnd, setYearEnd] = useState(
    record !== null && record.kind === "variant" ? String(record.yearEnd) : "",
  );
  const [stateResult, setStateResult] = useState<TaxonomyActionState | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const errorMessage = (): string | null => {
    if (stateResult === null || stateResult.success) return null;

    return t(`form.errors.${stateResult.message}`);
  };

  const error = errorMessage();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    setStateResult(null);

    const formData = new FormData();
    if (record !== null) formData.append("id", String(record.id));
    formData.append("name", name);

    if (kind === "make") {
      formData.append("image", image);
    }

    if (kind === "model") {
      if (makeId === null) {
        setStateResult({ success: false, message: "INVALID_PARENT" });
        return;
      }

      formData.append("makeId", String(makeId));
    }

    if (kind === "variant") {
      if (modelId === null) {
        setStateResult({ success: false, message: "INVALID_PARENT" });
        return;
      }

      const start = Number(yearStart);
      const end = Number(yearEnd);

      const validRange =
        Number.isInteger(start) &&
        Number.isInteger(end) &&
        start >= YEAR_MIN &&
        end <= YEAR_MAX &&
        end >= start;

      if (!validRange) {
        setStateResult({ success: false, message: "INVALID_YEAR_RANGE" });
        return;
      }

      formData.append("modelId", String(modelId));
      formData.append("yearStart", String(start));
      formData.append("yearEnd", String(end));
    }

    startTransition(async () => {
      let result: TaxonomyActionState;

      if (kind === "make") {
        result =
          mode === "create"
            ? await createMakeAction(formData)
            : await updateMakeAction(formData);
      } else if (kind === "model") {
        result =
          mode === "create"
            ? await createModelAction(formData)
            : await updateModelAction(formData);
      } else {
        result =
          mode === "create"
            ? await createModelVariantAction(formData)
            : await updateModelVariantAction(formData);
      }

      setStateResult(result);

      if (result.success) {
        router.refresh();
        onOpenChange(false);
      }
    });
  };


  const modelsByMake = groupModelsByMake(modelOptions);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent tone="admin" className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {mode === "create"
              ? t(`form.${kind}.createTitle`)
              : t(`form.${kind}.editTitle`)}
          </SheetTitle>
          <SheetDescription>
            {mode === "create"
              ? t(`form.${kind}.createDescription`)
              : t(`form.${kind}.editDescription`)}
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={submit}
          noValidate
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
        >
          <Field
            label={t("form.fields.name")}
            htmlFor={`taxonomy-${kind}-name`}
          >
            <Input tone="admin"
              id={`taxonomy-${kind}-name`}
              value={name}
              maxLength={NAME_MAX_LENGTH}
              disabled={isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>

          {kind === "make" && (
            <Field
              label={t("form.fields.image")}
              htmlFor="taxonomy-make-image"
            >
              <Input tone="admin"
                id="taxonomy-make-image"
                value={image}
                maxLength={IMAGE_MAX_LENGTH}
                disabled={isPending}
                placeholder={t("form.fields.imagePlaceholder")}
                onChange={(event) => setImage(event.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                {t("form.fields.imageHint")}
              </p>
            </Field>
          )}

          {kind === "model" && (
            <Field label={t("form.fields.make")} htmlFor="taxonomy-model-make">
              <Select
                value={makeId === null ? null : String(makeId)}
                onValueChange={(value) =>
                  setMakeId(value === null ? null : Number(value))
                }
                items={makeOptions.map((option) => ({
                  value: String(option.id),
                  label: option.name,
                }))}
              >
                <SelectTrigger tone="admin"
                  id="taxonomy-model-make"
                  aria-label={t("form.fields.make")}
                  className="w-full border-admin-border"
                >
                  <SelectValue placeholder={t("form.fields.makePlaceholder")} />
                </SelectTrigger>
                <SelectContent tone="admin">
                  {makeOptions.map((option) => (
                    <SelectItem key={option.id} value={String(option.id)}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          {kind === "variant" && (
            <>
              <Field
                label={t("form.fields.model")}
                htmlFor="taxonomy-variant-model"
              >
                <Select
                  value={modelId === null ? null : String(modelId)}
                  onValueChange={(value) =>
                    setModelId(value === null ? null : Number(value))
                  }
                  items={modelOptions.map((option) => ({
                    value: String(option.id),
                    label: `${option.makeName} · ${option.name}`,
                  }))}
                >
                  <SelectTrigger tone="admin"
                    id="taxonomy-variant-model"
                    aria-label={t("form.fields.model")}
                    className="w-full border-admin-border"
                  >
                    <SelectValue
                      placeholder={t("form.fields.modelPlaceholder")}
                    />
                  </SelectTrigger>
                  <SelectContent tone="admin">
                    {modelsByMake.map((group) => (
                      <SelectGroup key={group.makeName}>
                        <SelectLabel>{group.makeName}</SelectLabel>
                        {group.models.map((option) => (
                          <SelectItem key={option.id} value={String(option.id)}>
                            {option.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label={t("form.fields.yearStart")}
                  htmlFor="taxonomy-variant-year-start"
                >
                  <Input tone="admin"
                    id="taxonomy-variant-year-start"
                    type="number"
                    inputMode="numeric"
                    min={YEAR_MIN}
                    max={YEAR_MAX}
                    step={1}
                    value={yearStart}
                    disabled={isPending}
                    onChange={(event) => setYearStart(event.target.value)}
                  />
                </Field>
                <Field
                  label={t("form.fields.yearEnd")}
                  htmlFor="taxonomy-variant-year-end"
                >
                  <Input tone="admin"
                    id="taxonomy-variant-year-end"
                    type="number"
                    inputMode="numeric"
                    min={YEAR_MIN}
                    max={YEAR_MAX}
                    step={1}
                    value={yearEnd}
                    disabled={isPending}
                    onChange={(event) => setYearEnd(event.target.value)}
                  />
                </Field>
              </div>
            </>
          )}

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

