"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import {
  createClassifiedAction,
  type ClassifiedActionState,
} from "@/app/actions/classified.action";
import {
  bodyTypeValues,
  classifiedFormSchema,
  classifiedStatusValues,
  colorValues,
  drivetrainValues,
  fuelTypeValues,
  odoUnitValues,
  transmissionValues,
  type ClassifiedFormValues,
} from "@/app/schemas/classified.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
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
import { translateVehicleValue } from "@/lib/vehicle-value-label";

export interface ClassifiedOption {
  id: number;
  name: string;
}

export interface ClassifiedModelOption extends ClassifiedOption {
  makeId: number;
}

export interface ClassifiedVariantOption extends ClassifiedOption {
  modelId: number;
}

interface CreateClassifiedDialogProps {
  makes: ClassifiedOption[];
  models: ClassifiedModelOption[];
  variants: ClassifiedVariantOption[];
  locations: ClassifiedOption[];
}

interface ImageRow {
  key: string;
  src: string;
  alt: string;
}

const initialState: ClassifiedActionState = {
  success: false,
  message: "",
};

const CURRENT_YEAR = new Date().getFullYear();

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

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

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor?: string | undefined;
  error?: string | null | undefined;
  children: ReactNode;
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
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function CreateClassifiedDialog({
  makes,
  models,
  variants,
  locations,
}: CreateClassifiedDialogProps) {
  const t = useTranslations("Admin.classifieds");
  const tValues = useTranslations("VehicleValues");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [images, setImages] = useState<ImageRow[]>([
    { key: "initial", src: "", alt: "" },
  ]);
  const didHandleSuccess = useRef(false);
  const [isTransitionPending, startTransition] = useTransition();
  const [state, formAction, isActionPending] = useActionState(
    createClassifiedAction,
    initialState,
  );

  const {
    control,
    handleSubmit,
    register,
    reset,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<ClassifiedFormValues>({
    resolver: zodResolver(classifiedFormSchema),
    defaultValues: INITIAL_VALUES,
    mode: "onTouched",
  });

  const makeId = useWatch({ control, name: "makeId" });
  const modelId = useWatch({ control, name: "modelId" });
  const modelVariantId = useWatch({ control, name: "modelVariantId" });
  const year = useWatch({ control, name: "year" });
  const [slugTouched, setSlugTouched] = useState(false);

  const modelsForMake = useMemo(
    () => models.filter((model) => model.makeId === makeId),
    [makeId, models],
  );
  const variantsForModel = useMemo(
    () => variants.filter((variant) => variant.modelId === modelId),
    [modelId, variants],
  );

  // Sugerencia de slug (year-make-model-trim-sufijo) mientras el usuario no
  // escriba uno propio. Se limpia cualquier error previo para evitar mensajes
  // espurios cuando el slug generado ya es válido.
  useEffect(() => {
    if (slugTouched) return;

    const makeName = makes.find((make) => make.id === makeId)?.name ?? "";
    const modelName = models.find((model) => model.id === modelId)?.name ?? "";
    const variantName =
      modelVariantId === null
        ? ""
        : (variants.find((variant) => variant.id === modelVariantId)?.name ??
          "");

    if (!makeName || !modelName) return;

    const yearPart = Number.isFinite(year) ? String(year) : "";
    const base = slugify(
      [yearPart, makeName, modelName, variantName].filter(Boolean).join(" "),
    );

    if (base.length < 1) return;

    const suffix = crypto.randomUUID().slice(0, 4);
    const suggestion = `${base}-${suffix}`.slice(0, 120);

    setValue("slug", suggestion, { shouldValidate: false });
    clearErrors("slug");
  }, [
    makeId,
    modelId,
    modelVariantId,
    year,
    slugTouched,
    makes,
    models,
    variants,
    setValue,
    clearErrors,
  ]);

  const isSubmitting = isActionPending || isTransitionPending;

  useEffect(() => {
    if (!state.success || didHandleSuccess.current) return;

    didHandleSuccess.current = true;
    setOpen(false);
    reset(INITIAL_VALUES);
    setSlugTouched(false);
    setImages([{ key: crypto.randomUUID(), src: "", alt: "" }]);
    router.refresh();
  }, [state.success, reset, router]);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      didHandleSuccess.current = false;
      setSlugTouched(false);
      clearErrors();
    }

    setOpen(next);
  };

  const fieldError = (code: string | null | undefined) => {
    switch (code) {
      case "SLUG_REQUIRED":
        return t("form.errors.SLUG_REQUIRED");
      case "INVALID_SLUG":
        return t("form.errors.INVALID_SLUG");
      case "INVALID_NUMBER":
        return t("form.errors.INVALID_NUMBER");
      case "INVALID_IMAGE_URL":
        return t("form.errors.INVALID_IMAGE_URL");
      case "IMAGE_ALT_REQUIRED":
        return t("form.errors.IMAGE_ALT_REQUIRED");
      case "IMAGE_REQUIRED":
        return t("form.errors.IMAGE_REQUIRED");
      case "IMAGE_LIMIT":
        return t("form.errors.IMAGE_LIMIT");
      case undefined:
      case null:
        return null;
      default:
        return t("form.errors.INVALID_INPUT");
    }
  };

  const actionError = () => {
    switch (state.message) {
      case "SLUG_TAKEN":
        return t("form.errors.SLUG_TAKEN");
      case "VIN_TAKEN":
        return t("form.errors.VIN_TAKEN");
      case "DUPLICATE":
        return t("form.errors.DUPLICATE");
      case "UNAUTHORIZED":
        return t("form.errors.UNAUTHORIZED");
      case "INVALID_INPUT":
        return t("form.errors.INVALID_INPUT");
      case "ERROR":
        return t("form.errors.ERROR");
      case "":
        return null;
      default:
        return null;
    }
  };

  const enumOptions = (values: readonly string[]) =>
    values.map((value) => ({
      value,
      label: translateVehicleValue(value, tValues),
    }));

  const addImage = () => {
    setImages((current) =>
      current.length >= 5
        ? current
        : [...current, { key: crypto.randomUUID(), src: "", alt: "" }],
    );
  };

  const updateImage = (
    index: number,
    patch: Partial<Pick<ImageRow, "src" | "alt">>,
  ) => {
    setImages((current) =>
      current.map((image, position) =>
        position === index ? { ...image, ...patch } : image,
      ),
    );
  };

  const removeImage = (index: number) => {
    setImages((current) =>
      current.length <= 1
        ? current
        : current.filter((_, position) => position !== index),
    );
  };

  const onSubmit = (values: ClassifiedFormValues) => {
    const formData = new FormData();
    formData.append("slug", values.slug);
    formData.append("title", values.title);
    formData.append("description", values.description);
    formData.append("vin", values.vin);
    formData.append("year", String(values.year));
    formData.append("odoReading", String(values.odoReading));
    formData.append("doors", String(values.doors));
    formData.append("seats", String(values.seats));
    formData.append("price", String(values.price));
    formData.append("makeId", String(values.makeId));
    formData.append("modelId", String(values.modelId));
    formData.append(
      "modelVariantId",
      values.modelVariantId === null ? "" : String(values.modelVariantId),
    );
    formData.append(
      "locationId",
      values.locationId === null ? "" : String(values.locationId),
    );
    formData.append("status", values.status);
    formData.append("odoUnit", values.odoUnit);
    formData.append("bodyType", values.bodyType);
    formData.append("fuelType", values.fuelType);
    formData.append("transmission", values.transmission);
    formData.append("drivetrain", values.drivetrain);
    formData.append("color", values.color);
    formData.append("features", values.featuresText);
    formData.append(
      "images",
      JSON.stringify(
        images
          .filter(
            (image) => image.src.trim() !== "" || image.alt.trim() !== "",
          )
          .map((image, index) => ({
            src: image.src.trim(),
            alt: image.alt.trim(),
            isMain: index === 0,
          })),
      ),
    );

    startTransition(() => {
      formAction(formData);
    });
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="gap-1.5"
        onClick={() => handleOpenChange(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        {t("actions.create")}
      </Button>

      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto bg-card text-card-foreground sm:max-w-xl lg:max-w-[43.2rem]"
        >
          <SheetHeader>
            <SheetTitle>{t("form.title")}</SheetTitle>
            <SheetDescription>{t("form.description")}</SheetDescription>
          </SheetHeader>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="flex flex-1 flex-col gap-5 px-4 pb-4"
          >
            {actionError() && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
              >
                {actionError()}
              </p>
            )}

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-foreground">
                {t("form.sections.basic")}
              </legend>

              <Field
                label={t("form.fields.slug")}
                htmlFor="classified-slug"
                error={fieldError(errors.slug?.message ?? state.errors?.slug)}
              >
                <Controller
                  control={control}
                  name="slug"
                  render={({ field }) => (
                    <Input
                      id="classified-slug"
                      placeholder="2024-chevrolet-aveo-ls-ab12"
                      name={field.name}
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={(event) => {
                        const next = event.target.value.toLowerCase();
                        field.onChange(next);
                        const isEmpty = next.trim().length === 0;
                        setSlugTouched(!isEmpty);

                        if (isEmpty) {
                          clearErrors("slug");
                        }
                      }}
                    />
                  )}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("form.slugHint")}
                </p>
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label={t("form.fields.title")}
                  htmlFor="classified-title"
                  error={fieldError(errors.title?.message ?? state.errors?.title)}
                >
                  <Input id="classified-title" {...register("title")} />
                </Field>
                <Field
                  label={t("form.fields.vin")}
                  htmlFor="classified-vin"
                  error={fieldError(errors.vin?.message ?? state.errors?.vin)}
                >
                  <Input id="classified-vin" maxLength={32} {...register("vin")} />
                </Field>
              </div>

              <Field
                label={t("form.fields.description")}
                htmlFor="classified-description"
                error={fieldError(
                  errors.description?.message ?? state.errors?.description,
                )}
              >
                <textarea
                  id="classified-description"
                  rows={3}
                  className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  {...register("description")}
                />
              </Field>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-foreground">
                {t("form.sections.taxonomy")}
              </legend>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="makeId"
                  render={({ field }) => (
                    <OptionSelect
                      label={t("form.fields.make")}
                      value={String(field.value)}
                      onChange={(value) => {
                        field.onChange(Number(value));
                        setValue("modelId", 0);
                        setValue("modelVariantId", null);
                      }}
                      options={[
                        { value: "0", label: t("form.selectPlaceholder") },
                        ...makes.map((make) => ({
                          value: String(make.id),
                          label: make.name,
                        })),
                      ]}
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="modelId"
                  render={({ field }) => (
                    <OptionSelect
                      label={t("form.fields.model")}
                      value={String(field.value)}
                      onChange={(value) => {
                        field.onChange(Number(value));
                        setValue("modelVariantId", null);
                      }}
                      options={[
                        { value: "0", label: t("form.selectPlaceholder") },
                        ...modelsForMake.map((model) => ({
                          value: String(model.id),
                          label: model.name,
                        })),
                      ]}
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="modelVariantId"
                  render={({ field }) => (
                    <OptionSelect
                      label={t("form.fields.modelVariant")}
                      value={field.value === null ? "none" : String(field.value)}
                      onChange={(value) =>
                        field.onChange(value === "none" ? null : Number(value))
                      }
                      options={[
                        { value: "none", label: t("form.none") },
                        ...variantsForModel.map((variant) => ({
                          value: String(variant.id),
                          label: variant.name,
                        })),
                      ]}
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="locationId"
                  render={({ field }) => (
                    <OptionSelect
                      label={t("form.fields.location")}
                      value={field.value === null ? "none" : String(field.value)}
                      onChange={(value) =>
                        field.onChange(value === "none" ? null : Number(value))
                      }
                      options={[
                        { value: "none", label: t("form.none") },
                        ...locations.map((location) => ({
                          value: String(location.id),
                          label: location.name,
                        })),
                      ]}
                    />
                  )}
                />
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-foreground">
                {t("form.sections.specs")}
              </legend>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field
                  label={t("form.fields.year")}
                  htmlFor="classified-year"
                  error={fieldError(errors.year?.message ?? state.errors?.year)}
                >
                  <Input
                    id="classified-year"
                    type="number"
                    {...register("year", { valueAsNumber: true })}
                  />
                </Field>
                <Field
                  label={t("form.fields.odoReading")}
                  htmlFor="classified-odo"
                  error={fieldError(errors.odoReading?.message ?? state.errors?.odoReading)}
                >
                  <Input
                    id="classified-odo"
                    type="number"
                    min={0}
                    {...register("odoReading", { valueAsNumber: true })}
                  />
                </Field>
                <Field
                  label={t("form.fields.price")}
                  htmlFor="classified-price"
                  error={fieldError(errors.price?.message ?? state.errors?.price)}
                >
                  <Input
                    id="classified-price"
                    type="number"
                    min={0}
                    {...register("price", { valueAsNumber: true })}
                  />
                </Field>
                <Field
                  label={t("form.fields.doors")}
                  htmlFor="classified-doors"
                  error={fieldError(errors.doors?.message ?? state.errors?.doors)}
                >
                  <Input
                    id="classified-doors"
                    type="number"
                    min={1}
                    max={6}
                    {...register("doors", { valueAsNumber: true })}
                  />
                </Field>
                <Field
                  label={t("form.fields.seats")}
                  htmlFor="classified-seats"
                  error={fieldError(errors.seats?.message ?? state.errors?.seats)}
                >
                  <Input
                    id="classified-seats"
                    type="number"
                    min={1}
                    max={9}
                    {...register("seats", { valueAsNumber: true })}
                  />
                </Field>
                <Field
                  label={t("form.fields.status")}
                  htmlFor="classified-status"
                  error={fieldError(errors.status?.message ?? state.errors?.status)}
                >
                  <select
                    id="classified-status"
                    className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    {...register("status")}
                  >
                    {classifiedStatusValues.map((value) => (
                      <option key={value} value={value}>
                        {value === "LIVE"
                          ? t("filters.live")
                          : value === "DRAFT"
                            ? t("filters.draft")
                            : t("filters.sold")}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    id: "classified-odo-unit",
                    name: "odoUnit" as const,
                    label: t("form.fields.odoUnit"),
                    values: odoUnitValues,
                  },
                  {
                    id: "classified-body-type",
                    name: "bodyType" as const,
                    label: t("form.fields.bodyType"),
                    values: bodyTypeValues,
                  },
                  {
                    id: "classified-fuel-type",
                    name: "fuelType" as const,
                    label: t("form.fields.fuelType"),
                    values: fuelTypeValues,
                  },
                  {
                    id: "classified-transmission",
                    name: "transmission" as const,
                    label: t("form.fields.transmission"),
                    values: transmissionValues,
                  },
                  {
                    id: "classified-drivetrain",
                    name: "drivetrain" as const,
                    label: t("form.fields.drivetrain"),
                    values: drivetrainValues,
                  },
                  {
                    id: "classified-color",
                    name: "color" as const,
                    label: t("form.fields.color"),
                    values: colorValues,
                  },
                ].map((item) => (
                  <div key={item.name} className="flex flex-col gap-1.5">
                    <label
                      htmlFor={item.id}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {item.label}
                    </label>
                    <select
                      id={item.id}
                      className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      {...register(item.name)}
                    >
                      {enumOptions(item.values).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <Field
                label={t("form.fields.features")}
                htmlFor="classified-features"
                error={fieldError(
                  errors.featuresText?.message ?? state.errors?.features,
                )}
              >
                <textarea
                  id="classified-features"
                  rows={2}
                  placeholder={t("form.fields.featuresPlaceholder")}
                  className="min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  {...register("featuresText")}
                />
              </Field>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-foreground">
                {t("form.sections.images")}
              </legend>

              {state.errors?.images && (
                <p role="alert" className="text-xs text-destructive">
                  {fieldError(state.errors.images)}
                </p>
              )}

              <p className="text-[11px] text-muted-foreground">
                {t("form.imageHint")}
              </p>

              <div className="flex flex-col gap-2">
                {images.map((image, index) => (
                  <div
                    key={image.key}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-background/60 p-3 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <Input
                      value={image.src}
                      onChange={(event) =>
                        updateImage(index, { src: event.target.value })
                      }
                      placeholder={t("form.imageSrc")}
                      aria-label={`${t("form.imageSrc")} ${index + 1}`}
                    />
                    <Input
                      value={image.alt}
                      onChange={(event) =>
                        updateImage(index, { alt: event.target.value })
                      }
                      placeholder={t("form.imageAlt")}
                      aria-label={`${t("form.imageAlt")} ${index + 1}`}
                    />
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      disabled={images.length <= 1}
                      onClick={() => removeImage(index)}
                      aria-label={t("form.removeImage")}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="self-start border-border"
                disabled={images.length >= 5}
                onClick={addImage}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t("form.addImage")}
              </Button>
            </fieldset>

            <SheetFooter className="mt-auto flex-row justify-end gap-2 px-0">
              <Button
                type="button"
                variant="outline"
                className="border-border"
                disabled={isSubmitting}
                onClick={() => handleOpenChange(false)}
              >
                {t("form.cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting} className="gap-1.5">
                {isSubmitting ? (
                  <LoaderCircle
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isSubmitting ? t("form.submitting") : t("form.submit")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}

function OptionSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Select
        value={value}
        onValueChange={(next) => onChange(String(next))}
      >
        <SelectTrigger className="w-full border-input bg-background">
          <span className="truncate text-left">
            {options.find((option) => option.value === value)?.label ??
              options[0]?.label ??
              ""}
          </span>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
