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
import Image from "next/image";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  ScanSearch,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  decodeVinAction,
  type ClassifiedActionState,
} from "@/app/actions/classified.action";
import {
  discardClassifiedImageAction,
  prepareClassifiedImageUploadAction,
  uploadClassifiedImageAction,
  type ClassifiedImageMessageCode,
} from "@/app/actions/classified-image.action";
import { isTemporaryStorageKey, MAX_IMAGE_BYTES } from "@/lib/storage/types";
import type { VinDecodedData } from "@/lib/vin-decoder";
import {
  bodyTypeValues,
  classifiedFormSchema,
  classifiedStatusValues,
  colorValues,
  createClassifiedStatusValues,
  drivetrainValues,
  fuelTypeValues,
  MAX_CLASSIFIED_IMAGES,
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
  SelectValue,
} from "@/components/ui/select";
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

export interface ClassifiedImageValue {
  id: number | null;
  src: string;
  alt: string;
}

type ImageUploadStage =
  | "idle"
  | "compressing"
  | "uploading"
  | "ready"
  | "error";

interface ImageRow {
  key: string;
  id: number | null;
  src: string;
  alt: string;
  isMain: boolean;
  /**
   * Thumbhash real calculado por el servidor sobre los bytes subidos. `null`
   * para filas existentes (ya persistidas) y para subidas directas a R2, donde
   * el recálculo queda diferido.
   */
  thumbhash: string | null;
  previewUrl: string | null;
  stage: ImageUploadStage;
  progress: number;
  /** Archivo original conservado para reintentar una subida fallida. */
  pendingFile: File | null;
  error: ClassifiedImageMessageCode | null;
}

function isImageUploading(image: ImageRow): boolean {
  return (
    image.stage === "compressing" ||
    image.stage === "uploading" ||
    (image.stage === "idle" && image.pendingFile !== null)
  );
}

type VinFieldKey =
  | "year"
  | "doors"
  | "seats"
  | "make"
  | "model"
  | "trim"
  | "bodyType"
  | "fuelType"
  | "transmission"
  | "drivetrain"
  | "title";

/** Campos que pueden quedar marcados como autocompletados desde el VIN. */
type VinAppliedField = VinFieldKey | "description" | "features";

interface VinDiscrepancy {
  field: VinFieldKey;
  current: string;
  decoded: string;
}

type VinFeedback =
  | { kind: "error"; code: "INVALID_VIN" | "DECODE_FAILED" | "UNAUTHORIZED" }
  | { kind: "empty"; warnings: string[] }
  | { kind: "decoded"; applied: number; warnings: string[] }
  | {
      kind: "conflicts";
      conflicts: VinDiscrepancy[];
      warnings: string[];
      data: VinDecodedData;
    };

interface ClassifiedFormProps {
  mode: "create" | "edit";
  /**
   * `split`: datos a la izquierda e imágenes a la derecha (edición).
   * `stacked-end`: una sola columna con el bloque de imágenes al final (creación).
   */
  layoutVariant?: "split" | "stacked-end" | undefined;
  action: (
    prevState: ClassifiedActionState,
    formData: FormData,
  ) => Promise<ClassifiedActionState>;
  recordId?: number | undefined;
  initialValues: ClassifiedFormValues;
  initialImages: ClassifiedImageValue[];
  makes: ClassifiedOption[];
  models: ClassifiedModelOption[];
  variants: ClassifiedVariantOption[];
  locations: ClassifiedOption[];
  redirectTo?: string | undefined;
  onSuccess?: (() => void) | undefined;
  onCancel?: (() => void) | undefined;
}

const initialState: ClassifiedActionState = {
  success: false,
  message: "",
};

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const MAX_CLIENT_SOURCE_BYTES = 12 * 1024 * 1024;
const COMPRESS_MAX_DIMENSION = 2000;
const MAX_CONCURRENT_UPLOADS = 3;

function altFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim()
    .slice(0, 160);
}

/** Compresión opcional en cliente: reescala a 2000px y convierte a WebP. */
async function prepareImageFile(file: File, compress: boolean): Promise<File> {
  if (!compress) return file;

  try {
    const bitmap = await createImageBitmap(file);

    try {
      const scale = Math.min(
        1,
        COMPRESS_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
      );
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) return file;

      context.drawImage(bitmap, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/webp", 0.82);
      });

      if (!blob || blob.size === 0) return file;

      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      return new File([blob], `${baseName}.webp`, { type: "image/webp" });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

/** Sube el archivo directo al bucket con progreso real vía XHR. */
function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.timeout = 5 * 60 * 1000;

    xhr.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable || event.total <= 0) return;

      onProgress(
        Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100))),
      );
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }

      reject(new Error("Direct upload failed"));
    });
    xhr.addEventListener("error", () => {
      reject(new Error("Direct upload failed"));
    });
    xhr.addEventListener("abort", () => {
      reject(new Error("Direct upload aborted"));
    });
    xhr.addEventListener("timeout", () => {
      reject(new Error("Direct upload timed out"));
    });

    xhr.send(file);
  });
}

/**
 * `useRouter` de next-intl antepone el locale activo. Si la ruta destino ya
 * viene prefijada (`/en/admin/...`), se elimina el prefijo para evitar
 * redirecciones a `/en/en/...`.
 */
function stripLocalePrefix(path: string, locale: string): string {
  const prefix = `/${locale}`;
  let result = path;

  while (result === prefix || result.startsWith(`${prefix}/`)) {
    result = result === prefix ? "/" : result.slice(prefix.length);
  }

  return result;
}

function vinRingClass(applied: boolean | undefined): string {
  return applied ? "ring-1 ring-admin-focus/40" : "";
}

function VinBadge() {
  const t = useTranslations("Admin.classifieds");

  return (
    <span
      title={t("form.vin.autofilled")}
      aria-label={t("form.vin.autofilled")}
      className="inline-flex items-center rounded-full bg-admin-nav-active/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-admin-accent-ink uppercase"
    >
      {t("form.vin.badge")}
    </span>
  );
}

function Field({
  label,
  htmlFor,
  error,
  vinApplied = false,
  children,
}: {
  label: string;
  htmlFor?: string | undefined;
  error?: string | null | undefined;
  vinApplied?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium text-muted-foreground"
        >
          {label}
        </label>
        {vinApplied && <VinBadge />}
      </div>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ClassifiedForm({
  mode,
  layoutVariant = "split",
  action,
  recordId,
  initialValues,
  initialImages,
  makes,
  models,
  variants,
  locations,
  redirectTo,
  onSuccess,
  onCancel,
}: ClassifiedFormProps) {
  const t = useTranslations("Admin.classifieds");
  const tValues = useTranslations("VehicleValues");
  const locale = useLocale();
  const router = useRouter();
  const [images, setImages] = useState<ImageRow[]>(() =>
    initialImages.length > 0
      ? initialImages.map((image, index) => ({
          key: crypto.randomUUID(),
          id: image.id,
          src: image.src,
          alt: image.alt,
          isMain: index === 0,
          thumbhash: null,
          previewUrl: null,
          stage: "ready",
          progress: 100,
          pendingFile: null,
          error: null,
        }))
      : [
          {
            key: "initial",
            id: null,
            src: "",
            alt: "",
            isMain: true,
            thumbhash: null,
            previewUrl: null,
            stage: "idle",
            progress: 0,
            pendingFile: null,
            error: null,
          },
        ],
  );
  const [compressImages, setCompressImages] = useState(true);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const imagesRef = useRef(images);
  const activeUploadsRef = useRef<Set<string>>(new Set());
  const uploadSlotsRef = useRef(0);
  const uploadWaitersRef = useRef<Array<() => void>>([]);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    const urls = objectUrlsRef.current;

    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);
  const didHandleSuccess = useRef(false);
  const [isTransitionPending, startTransition] = useTransition();
  const [state, formAction, isActionPending] = useActionState(
    action,
    initialState,
  );
  const [slugTouched, setSlugTouched] = useState(mode === "edit");

  // El alta solo puede nacer en LIVE o DRAFT; SOLD se alcanza al cerrar venta.
  const statusOptions =
    mode === "create" ? createClassifiedStatusValues : classifiedStatusValues;

  const {
    control,
    handleSubmit,
    register,
    setValue,
    getValues,
    clearErrors,
    formState: { errors, dirtyFields },
  } = useForm<ClassifiedFormValues>({
    resolver: zodResolver(classifiedFormSchema),
    defaultValues: initialValues,
    mode: "onTouched",
  });

  const makeId = useWatch({ control, name: "makeId" });
  const modelId = useWatch({ control, name: "modelId" });
  const modelVariantId = useWatch({ control, name: "modelVariantId" });
  const year = useWatch({ control, name: "year" });

  const modelsForMake = useMemo(
    () => models.filter((model) => model.makeId === makeId),
    [makeId, models],
  );
  const variantsForModel = useMemo(
    () => variants.filter((variant) => variant.modelId === modelId),
    [modelId, variants],
  );

  // En alta se sugiere el slug; en edición se respeta el valor persistido.
  useEffect(() => {
    if (mode !== "create" || slugTouched) return;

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
    setValue("slug", `${base}-${suffix}`.slice(0, 120), {
      shouldValidate: false,
    });
    clearErrors("slug");
  }, [
    mode,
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

  const isUploading = images.some(isImageUploading);
  const hasImageErrors = images.some((image) => image.stage === "error");
  const isSubmitting = isActionPending || isTransitionPending || isUploading;
  const [vinFeedback, setVinFeedback] = useState<VinFeedback | null>(null);
  const [isDecodingVin, startVinTransition] = useTransition();
  const [vinAppliedFields, setVinAppliedFields] = useState<VinAppliedField[]>(
    [],
  );

  const isVinApplied = (field: VinAppliedField) =>
    vinAppliedFields.includes(field);

  const clearVinApplied = (...fields: VinAppliedField[]) => {
    setVinAppliedFields((current) =>
      current.some((field) => fields.includes(field))
        ? current.filter((field) => !fields.includes(field))
        : current,
    );
  };
  const vinValue = useWatch({ control, name: "vin" });
  const vinReady = /^[A-HJ-NPR-Z0-9]{17}$/.test(
    vinValue.trim().toUpperCase().replace(/\s+/g, ""),
  );

  const resolveVinTaxonomy = (data: VinDecodedData) => {
    const { makeName, modelName, trimName } = data;

    const makeId = makeName
      ? (makes.find((make) => slugify(make.name) === slugify(makeName))?.id ??
        null)
      : null;
    const modelId =
      makeId !== null && modelName
        ? (models.find(
            (model) =>
              model.makeId === makeId &&
              slugify(model.name) === slugify(modelName),
          )?.id ?? null)
        : null;
    const variantId =
      modelId !== null && trimName
        ? (variants.find(
            (variant) =>
              variant.modelId === modelId &&
              slugify(variant.name) === slugify(trimName),
          )?.id ?? null)
        : null;

    return { makeId, modelId, variantId };
  };

  const buildEngineSummary = (data: VinDecodedData): string[] => {
    const parts: string[] = [];

    if (data.engineCylinders !== null) {
      parts.push(
        t("form.vin.suggest.cylinders", { count: data.engineCylinders }),
      );
    }

    if (data.displacementLiters !== null) {
      parts.push(
        t("form.vin.suggest.displacement", {
          liters: data.displacementLiters.toFixed(1),
        }),
      );
    }

    if (data.engineHorsepower !== null) {
      parts.push(
        t("form.vin.suggest.horsepower", { hp: data.engineHorsepower }),
      );
    }

    return parts;
  };

  const buildVinDescription = (data: VinDecodedData): string => {
    const header = [data.year, data.makeName, data.modelName, data.trimName]
      .filter((part) => part !== null && part !== "")
      .join(" ")
      .trim();

    const details = [
      data.bodyType ? translateVehicleValue(data.bodyType, tValues) : null,
      data.doors !== null
        ? t("form.vin.suggest.doors", { count: data.doors })
        : null,
      data.fuelType ? translateVehicleValue(data.fuelType, tValues) : null,
      data.transmission
        ? translateVehicleValue(data.transmission, tValues)
        : null,
      data.drivetrain
        ? translateVehicleValue(data.drivetrain, tValues)
        : null,
    ].filter((part): part is string => part !== null && part !== "");

    const engine = buildEngineSummary(data).join(" · ");
    const plant =
      data.plantCity && data.plantCountry
        ? t("form.vin.suggest.plant", {
            city: data.plantCity,
            country: data.plantCountry,
          })
        : null;

    return [header, details.join(", "), engine, plant]
      .filter(
        (part): part is string =>
          typeof part === "string" && part.trim() !== "",
      )
      .join(". ")
      .trim();
  };

  const buildVinFeatures = (data: VinDecodedData): string => {
    const safetyLabels: Record<string, string> = {
      ABS: t("form.vin.suggest.safety.ABS"),
      ESC: t("form.vin.suggest.safety.ESC"),
      AIRBAGS: t("form.vin.suggest.safety.AIRBAGS"),
      SEAT_BELTS: t("form.vin.suggest.safety.SEAT_BELTS"),
    };

    const safety = data.safety
      .map((code) => safetyLabels[code])
      .filter((label): label is string => typeof label === "string");

    return [...safety, ...buildEngineSummary(data)].join(", ");
  };

  const applyDecodedVin = (data: VinDecodedData, overwrite: boolean) => {
    const applied: VinAppliedField[] = [];
    const conflicts: VinDiscrepancy[] = [];
    const { makeId, modelId, variantId } = resolveVinTaxonomy(data);

    const currentMakeId = getValues("makeId");
    const currentModelId = getValues("modelId");
    const currentVariantId = getValues("modelVariantId");
    const makeNameOf = (id: number) =>
      id > 0
        ? (makes.find((make) => make.id === id)?.name ?? t("form.none"))
        : t("form.none");
    const modelNameOf = (id: number) =>
      id > 0
        ? (models.find((model) => model.id === id)?.name ?? t("form.none"))
        : t("form.none");

    if (makeId !== null) {
      const makeEmpty = currentMakeId === 0;

      if (overwrite || makeEmpty) {
        setValue("makeId", makeId, { shouldValidate: false });
        setValue("modelId", modelId ?? 0, { shouldValidate: false });
        setValue("modelVariantId", variantId, { shouldValidate: false });
        applied.push("make");

        if (modelId !== null) applied.push("model");
        if (variantId !== null) applied.push("trim");
      } else if (makeId !== currentMakeId) {
        conflicts.push({
          field: "make",
          current: makeNameOf(currentMakeId),
          decoded: data.makeName ?? t("form.none"),
        });

        if (modelId !== null && modelId !== currentModelId) {
          conflicts.push({
            field: "model",
            current: modelNameOf(currentModelId),
            decoded: data.modelName ?? t("form.none"),
          });
        }
      } else if (modelId !== null) {
        if (overwrite || currentModelId === 0) {
          setValue("modelId", modelId, { shouldValidate: false });
          setValue("modelVariantId", variantId, { shouldValidate: false });
          applied.push("model");

          if (variantId !== null) applied.push("trim");
        } else if (modelId !== currentModelId) {
          conflicts.push({
            field: "model",
            current: modelNameOf(currentModelId),
            decoded: data.modelName ?? t("form.none"),
          });
        } else if (variantId !== null && variantId !== currentVariantId) {
          if (overwrite || currentVariantId === null) {
            setValue("modelVariantId", variantId, { shouldValidate: false });
            applied.push("trim");
          } else {
            conflicts.push({
              field: "trim",
              current:
                variants.find((variant) => variant.id === currentVariantId)
                  ?.name ?? t("form.none"),
              decoded: data.trimName ?? t("form.none"),
            });
          }
        }
      }
    }

    const applyNumber = (
      key: "year" | "doors" | "seats",
      decodedValue: number | null,
      field: VinFieldKey,
    ) => {
      if (decodedValue === null) return;

      const current = getValues(key);

      if (current === decodedValue) return;

      const empty = !Number.isFinite(current) || current <= 0;
      const untouched = mode === "create" && !dirtyFields[key];

      if (overwrite || empty || untouched) {
        setValue(key, decodedValue, { shouldValidate: false });
        applied.push(field);
      } else {
        conflicts.push({
          field,
          current: String(current),
          decoded: String(decodedValue),
        });
      }
    };

    applyNumber("year", data.year, "year");
    applyNumber("doors", data.doors, "doors");
    applyNumber("seats", data.seats, "seats");

    const applyEnum = (
      key: "bodyType" | "fuelType" | "transmission" | "drivetrain",
      decodedValue: string | null,
      field: VinFieldKey,
    ) => {
      if (decodedValue === null) return;

      const current = getValues(key);

      if (current === decodedValue) return;

      if (!(overwrite || !dirtyFields[key])) {
        conflicts.push({
          field,
          current: translateVehicleValue(String(current), tValues),
          decoded: translateVehicleValue(decodedValue, tValues),
        });
        return;
      }

      applied.push(field);

      switch (key) {
        case "bodyType":
          setValue("bodyType", decodedValue as ClassifiedFormValues["bodyType"], {
            shouldValidate: false,
          });
          break;
        case "fuelType":
          setValue("fuelType", decodedValue as ClassifiedFormValues["fuelType"], {
            shouldValidate: false,
          });
          break;
        case "transmission":
          setValue(
            "transmission",
            decodedValue as ClassifiedFormValues["transmission"],
            { shouldValidate: false },
          );
          break;
        case "drivetrain":
          setValue(
            "drivetrain",
            decodedValue as ClassifiedFormValues["drivetrain"],
            { shouldValidate: false },
          );
          break;
      }
    };

    applyEnum("bodyType", data.bodyType, "bodyType");
    applyEnum("fuelType", data.fuelType, "fuelType");
    applyEnum("transmission", data.transmission, "transmission");
    applyEnum("drivetrain", data.drivetrain, "drivetrain");

    const title = [data.year, data.makeName, data.modelName, data.trimName]
      .filter((part) => part !== null && part !== "")
      .join(" ")
      .trim();

    if (
      title !== "" &&
      (overwrite ||
        (getValues("title").trim() === "" && !dirtyFields.title))
    ) {
      setValue("title", title, { shouldValidate: false });
      applied.push("title");
    }

    const description = buildVinDescription(data);

    if (
      description !== "" &&
      (overwrite ||
        (getValues("description").trim() === "" && !dirtyFields.description))
    ) {
      setValue("description", description, { shouldValidate: false });
      applied.push("description");
    }

    const features = buildVinFeatures(data);

    if (
      features !== "" &&
      (overwrite ||
        (getValues("featuresText").trim() === "" &&
          !dirtyFields.featuresText))
    ) {
      setValue("featuresText", features, { shouldValidate: false });
      applied.push("features");
    }

    return { applied, conflicts };
  };

  const handleDecodeVin = () => {
    if (!vinReady) return;

    setVinFeedback(null);
    setVinAppliedFields([]);

    startVinTransition(async () => {
      const result = await decodeVinAction(vinValue);

      if (!result.success || result.data === null) {
        const code =
          result.message === "INVALID_VIN" || result.message === "UNAUTHORIZED"
            ? result.message
            : "DECODE_FAILED";

        setVinFeedback({ kind: "error", code });
        return;
      }

      const hasData = Object.values(result.data).some((value) =>
        Array.isArray(value) ? value.length > 0 : value !== null,
      );

      if (!hasData) {
        setVinFeedback({ kind: "empty", warnings: result.warnings });
        return;
      }

      const { applied, conflicts } = applyDecodedVin(result.data, false);

      setVinAppliedFields(applied);

      if (conflicts.length > 0) {
        setVinFeedback({
          kind: "conflicts",
          conflicts,
          warnings: result.warnings,
          data: result.data,
        });
        return;
      }

      setVinFeedback({
        kind: "decoded",
        applied: applied.length,
        warnings: result.warnings,
      });
    });
  };

  const applyVinConflicts = (data: VinDecodedData, warnings: string[]) => {
    const { applied } = applyDecodedVin(data, true);

    setVinAppliedFields(applied);
    setVinFeedback({
      kind: "decoded",
      applied: applied.length,
      warnings,
    });
  };

  useEffect(() => {
    if (!state.success || didHandleSuccess.current) return;

    didHandleSuccess.current = true;

    if (redirectTo) {
      router.replace(stripLocalePrefix(redirectTo, locale));
      return;
    }

    onSuccess?.();
  }, [state.success, redirectTo, router, onSuccess, locale]);

  // FORM_HANDLERS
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
      case "INVALID_IMAGE_REFERENCE":
        return t("form.errors.INVALID_IMAGE_REFERENCE");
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
      case "NOT_FOUND":
        return t("form.errors.NOT_FOUND");
      case "SOLD_NOT_EDITABLE":
        return t("form.errors.SOLD_NOT_EDITABLE");
      case "HAS_RESERVATIONS":
        return t("form.errors.HAS_RESERVATIONS");
      case "ACTIVE_RESERVATIONS":
        return t("form.errors.ACTIVE_RESERVATIONS");
      case "SOLD_LOCKED":
        return t("form.errors.SOLD_LOCKED");
      case "CONFLICT":
        return t("form.errors.CONFLICT");
      case "UNAUTHORIZED":
        return t("form.errors.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("form.errors.FORBIDDEN");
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

  const imageUploadError = (code: ClassifiedImageMessageCode | null) => {
    switch (code) {
      case "INVALID_FILE":
        return t("form.imageUpload.errors.INVALID_FILE");
      case "INVALID_TYPE":
        return t("form.imageUpload.errors.INVALID_TYPE");
      case "INVALID_SIZE":
        return t("form.imageUpload.errors.INVALID_SIZE");
      case "INVALID_DIMENSIONS":
        return t("form.imageUpload.errors.INVALID_DIMENSIONS");
      case "INVALID_IMAGE":
        return t("form.imageUpload.errors.INVALID_IMAGE");
      case "UNAUTHORIZED":
        return t("form.imageUpload.errors.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("form.imageUpload.errors.FORBIDDEN");
      case "ERROR":
        return t("form.imageUpload.errors.ERROR");
      case "SUCCESS":
      case null:
        return null;
    }
  };

  const revokePreviewUrl = (url: string | null) => {
    if (url === null) return;

    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(url);
  };

  const discardTemporaryImage = (key: string) => {
    if (!isTemporaryStorageKey(key)) return;

    const formData = new FormData();
    formData.append("key", key);
    void discardClassifiedImageAction(formData).catch(() => undefined);
  };

  const patchImageRow = (key: string, patch: Partial<ImageRow>) => {
    setImages((current) =>
      current.map((image) =>
        image.key === key ? { ...image, ...patch } : image,
      ),
    );
  };

  const acquireUploadSlot = () =>
    new Promise<void>((resolve) => {
      if (uploadSlotsRef.current < MAX_CONCURRENT_UPLOADS) {
        uploadSlotsRef.current += 1;
        resolve();
        return;
      }

      uploadWaitersRef.current.push(() => {
        uploadSlotsRef.current += 1;
        resolve();
      });
    });

  const releaseUploadSlot = () => {
    uploadSlotsRef.current = Math.max(0, uploadSlotsRef.current - 1);
    uploadWaitersRef.current.shift()?.();
  };

  const uploadImageFile = async (
    rowKey: string,
    file: File,
    previous: Pick<ImageRow, "id" | "src" | "previewUrl">,
  ) => {
    if (activeUploadsRef.current.has(rowKey)) return;

    activeUploadsRef.current.add(rowKey);
    let slotAcquired = false;

    patchImageRow(rowKey, {
      stage: "idle",
      progress: 0,
      pendingFile: file,
      error: null,
    });

    try {
      if (file.size > MAX_CLIENT_SOURCE_BYTES) {
        patchImageRow(rowKey, {
          stage: "error",
          progress: 100,
          error: "INVALID_SIZE",
        });
        return;
      }

      await acquireUploadSlot();
      slotAcquired = true;

      patchImageRow(rowKey, {
        stage: "compressing",
        progress: 25,
        pendingFile: file,
        error: null,
      });

      const uploadFile = await prepareImageFile(file, compressImages);

      if (uploadFile.size > MAX_IMAGE_BYTES) {
        patchImageRow(rowKey, {
          stage: "error",
          progress: 100,
          error: "INVALID_SIZE",
        });
        return;
      }

      const previewUrl = URL.createObjectURL(uploadFile);
      objectUrlsRef.current.add(previewUrl);

      setImages((current) =>
        current.map((image) =>
          image.key === rowKey
            ? {
                ...image,
                previewUrl,
                stage: "uploading",
                progress: 1,
                alt:
                  image.alt.trim() === ""
                    ? altFromFileName(file.name)
                    : image.alt,
              }
            : image,
        ),
      );

      const targetFormData = new FormData();
      targetFormData.append("mimeType", uploadFile.type);
      targetFormData.append("size", String(uploadFile.size));

      const failUpload = (message: ClassifiedImageMessageCode) => {
        revokePreviewUrl(previewUrl);
        patchImageRow(rowKey, {
          previewUrl: previous.previewUrl,
          stage: "error",
          progress: 100,
          pendingFile: file,
          error: message,
        });
      };

      let presignedTempKey: string | null = null;

      try {
        const target =
          await prepareClassifiedImageUploadAction(targetFormData);

        if (!target.success) {
          failUpload(target.message);
          return;
        }

        let uploadedKey: string | null = null;
        let uploadedThumbhash: string | null = null;

        if (target.mode === "presigned") {
          presignedTempKey = target.tempKey;

          await uploadFileToPresignedUrl(
            target.uploadUrl,
            uploadFile,
            target.headers["Content-Type"],
            (percent) => {
              patchImageRow(rowKey, {
                stage: "uploading",
                progress: Math.min(99, Math.max(1, percent)),
              });
            },
          );
          uploadedKey = target.tempKey;
          presignedTempKey = null;
        } else {
          patchImageRow(rowKey, { stage: "uploading", progress: 70 });

          const formData = new FormData();
          formData.append("file", uploadFile);

          const result = await uploadClassifiedImageAction(formData);

          if (!result.success || !result.key) {
            failUpload(
              result.message === "SUCCESS" ? "ERROR" : result.message,
            );
            return;
          }

          uploadedKey = result.key;
          uploadedThumbhash = result.thumbhash ?? null;
        }

        if (uploadedKey === null) {
          failUpload("ERROR");
          return;
        }

        const stillPresent = imagesRef.current.some(
          (image) => image.key === rowKey,
        );

        if (!stillPresent) {
          discardTemporaryImage(uploadedKey);
          revokePreviewUrl(previewUrl);
          return;
        }

        if (previous.id === null) {
          discardTemporaryImage(previous.src);
        }
        revokePreviewUrl(previous.previewUrl);

        patchImageRow(rowKey, {
          id: null,
          src: uploadedKey,
          thumbhash: uploadedThumbhash,
          previewUrl,
          stage: "ready",
          progress: 100,
          pendingFile: null,
          error: null,
        });
      } catch {
        if (presignedTempKey !== null) {
          discardTemporaryImage(presignedTempKey);
        }
        failUpload("ERROR");
      }
    } finally {
      if (slotAcquired) releaseUploadSlot();
      activeUploadsRef.current.delete(rowKey);
    }
  };

  const handleImageFiles = (files: File[]) => {
    const current = imagesRef.current;

    if (files.length === 0 || current.length >= MAX_CLASSIFIED_IMAGES) return;

    const emptyRowIndex = current.findIndex(
      (image) =>
        image.src === "" &&
        image.stage === "idle" &&
        image.previewUrl === null &&
        image.pendingFile === null,
    );
    const capacity =
      MAX_CLASSIFIED_IMAGES - current.length + (emptyRowIndex >= 0 ? 1 : 0);
    const selected = files.slice(0, Math.max(0, capacity));

    if (selected.length === 0) return;

    let fileIndex = 0;
    const emptyRow = emptyRowIndex >= 0 ? current[emptyRowIndex] : undefined;

    if (emptyRow && selected[0]) {
      void uploadImageFile(emptyRow.key, selected[0], {
        id: emptyRow.id,
        src: emptyRow.src,
        previewUrl: emptyRow.previewUrl,
      });
      fileIndex = 1;
    }

    const remaining = selected.slice(fileIndex);

    if (remaining.length === 0) return;

    const startsEmpty = current.length === 0;
    const newRows: ImageRow[] = remaining.map((file, index) => ({
      key: crypto.randomUUID(),
      id: null,
      src: "",
      alt: altFromFileName(file.name),
      isMain: startsEmpty && index === 0,
      thumbhash: null,
      previewUrl: null,
      stage: "idle",
      progress: 0,
      pendingFile: null,
      error: null,
    }));

    setImages((currentImages) => {
      const room = MAX_CLASSIFIED_IMAGES - currentImages.length;

      return room > 0
        ? [...currentImages, ...newRows.slice(0, room)]
        : currentImages;
    });

    remaining.forEach((file, index) => {
      const row = newRows[index];

      if (row) {
        void uploadImageFile(row.key, file, {
          id: null,
          src: "",
          previewUrl: null,
        });
      }
    });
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

  const setMainImage = (key: string) => {
    setImages((current) => {
      const selectedIndex = current.findIndex((image) => image.key === key);
      const selected = current[selectedIndex];

      if (!selected) return current;

      const next = [
        selected,
        ...current.filter((image) => image.key !== key),
      ];

      // La portada siempre ocupa el índice 0 y es la única con `isMain`.
      return next.map((image, index) => ({
        ...image,
        isMain: index === 0,
      }));
    });
  };

  const moveImage = (key: string, offset: -1 | 1) => {
    setImages((current) => {
      const from = current.findIndex((image) => image.key === key);
      const to = from + offset;
      const moved = current[from];

      // La portada permanece fija en el índice 0.
      if (!moved || moved.isMain || from < 1) return current;
      if (to < 1 || to >= current.length) return current;

      const next = [...current];
      const target = next[to];

      if (!target) return current;

      next[from] = target;
      next[to] = moved;

      return next;
    });
  };

  const retryImage = (key: string) => {
    const image = imagesRef.current.find((row) => row.key === key);

    if (!image?.pendingFile || isImageUploading(image)) return;

    void uploadImageFile(key, image.pendingFile, {
      id: image.id,
      src: image.src,
      previewUrl: image.previewUrl,
    });
  };

  const removeImage = (key: string) => {
    const target = imagesRef.current.find((image) => image.key === key);

    if (!target) return;

    // Una imagen fallida siempre puede quitarse para desbloquear el formulario.
    if (imagesRef.current.length <= 1 && target.stage !== "error") return;

    revokePreviewUrl(target.previewUrl);
    if (target.id === null) {
      discardTemporaryImage(target.src);
    }

    setImages((current) => {
      const next = current.filter((image) => image.key !== target.key);

      // Garantiza exactamente una imagen principal tras el borrado.
      if (!next.some((image) => image.isMain) && next[0]) {
        next[0] = { ...next[0], isMain: true };
      }

      return next;
    });
  };

  const onSubmit = (values: ClassifiedFormValues) => {
    if (images.some(isImageUploading) || hasImageErrors) return;

    const formData = new FormData();

    if (recordId !== undefined) {
      formData.append("id", String(recordId));
    }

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
    const filledImages = images.filter(
      (image) => image.src.trim() !== "",
    );
    const mainIndex = Math.max(
      filledImages.findIndex((image) => image.isMain),
      0,
    );

    formData.append(
      "images",
      JSON.stringify(
        filledImages.map((image, index) => ({
          id: image.id,
          src: image.src.trim(),
          alt: image.alt.trim(),
          isMain: index === mainIndex,
          // Solo se envía cuando el servidor calculó un hash real; las filas
          // existentes y las subidas directas a R2 lo omiten.
          ...(image.thumbhash === null ? {} : { thumbhash: image.thumbhash }),
        })),
      ),
    );

    startTransition(() => {
      formAction(formData);
    });
  };

  const pendingVinConflicts =
    vinFeedback?.kind === "conflicts" ? vinFeedback : null;

  const vinFieldLabels: Record<VinFieldKey, string> = {
    year: t("form.vin.fields.year"),
    doors: t("form.vin.fields.doors"),
    seats: t("form.vin.fields.seats"),
    make: t("form.vin.fields.make"),
    model: t("form.vin.fields.model"),
    trim: t("form.vin.fields.trim"),
    bodyType: t("form.vin.fields.bodyType"),
    fuelType: t("form.vin.fields.fuelType"),
    transmission: t("form.vin.fields.transmission"),
    drivetrain: t("form.vin.fields.drivetrain"),
    title: t("form.vin.fields.title"),
  };

  // Salvaguarda: si next-intl devolviera la ruta literal de la clave, se
  // muestra una etiqueta genérica en lugar de un path interno.
  const vinFieldLabel = (key: VinFieldKey): string => {
    const label = vinFieldLabels[key];

    return label.includes("Admin.classifieds")
      ? t("form.vin.unknownField")
      : label;
  };

  const mainImageIndex = Math.max(
    0,
    images.findIndex((image) => image.isMain),
  );
  const mainImage = images[mainImageIndex];
  const secondaryImages = images
    .map((image, index) => ({ image, index }))
    .filter(({ index }) => index !== mainImageIndex);

  const imageStageLabel = (stage: ImageUploadStage) => {
    switch (stage) {
      case "idle":
        return t("form.imageUpload.stages.idle");
      case "compressing":
        return t("form.imageUpload.stages.compressing");
      case "uploading":
        return t("form.imageUpload.stages.uploading");
      case "ready":
        return t("form.imageUpload.stages.ready");
      case "error":
        return t("form.imageUpload.stages.error");
    }
  };

  const renderImageStatus = (image: ImageRow, index: number) => {
    if (image.stage === "idle" && image.pendingFile === null) return null;

    const label = imageStageLabel(image.stage);
    const isError = image.stage === "error";

    return (
      <div className="flex flex-col gap-1" aria-live="polite">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span
            className={
              isError
                ? "font-medium text-destructive"
                : "font-medium text-admin-foreground"
            }
          >
            {label}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {image.progress}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={image.progress}
          aria-valuetext={label}
          aria-label={`${t("form.imageUpload.progress")} ${index + 1}`}
          className="h-1.5 w-full overflow-hidden rounded-full bg-admin-border/60"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              isError ? "bg-destructive" : "bg-admin-action"
            }`}
            style={{ width: `${image.progress}%` }}
          />
        </div>
      </div>
    );
  };

  const renderImageActions = (image: ImageRow, index: number) => {
    const uploading = isImageUploading(image);
    const canRemove = images.length > 1 || image.stage === "error";

    return (
      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          size="icon-lg"
          variant="admin-ghost"
          className="size-10"
          disabled={index <= 1}
          onClick={() => moveImage(image.key, -1)}
          aria-label={`${t("form.imageControls.moveUp")} ${index + 1}`}
          title={t("form.imageControls.moveUp")}
        >
          <ArrowUp className="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-lg"
          variant="admin-ghost"
          className="size-10"
          disabled={image.isMain || index === images.length - 1}
          onClick={() => moveImage(image.key, 1)}
          aria-label={`${t("form.imageControls.moveDown")} ${index + 1}`}
          title={t("form.imageControls.moveDown")}
        >
          <ArrowDown className="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-lg"
          variant={image.isMain ? "admin-selected" : "admin-ghost"}
          className="size-10"
          disabled={image.isMain}
          onClick={() => setMainImage(image.key)}
          aria-label={`${t("form.imageControls.setMain")} ${index + 1}`}
          aria-pressed={image.isMain}
          title={t("form.imageControls.setMain")}
        >
          <Star className="size-4" aria-hidden="true" />
        </Button>
        {image.stage === "error" && image.pendingFile && (
          <Button
            type="button"
            size="icon-lg"
            variant="admin-outline"
            className="size-10"
            disabled={uploading}
            onClick={() => retryImage(image.key)}
            aria-label={`${t("form.imageUpload.retry")} ${index + 1}`}
            title={t("form.imageUpload.retry")}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
          </Button>
        )}
        <Button
          type="button"
          size="icon-lg"
          variant="admin-ghost"
          className="size-10"
          disabled={!canRemove}
          onClick={() => removeImage(image.key)}
          aria-label={`${t("form.removeImage")} ${index + 1}`}
          title={t("form.removeImage")}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
    );
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-1 flex-col gap-5"
    >
      {actionError() && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {actionError()}
        </p>
      )}

      <div
        className={
          layoutVariant === "split"
            ? "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start xl:gap-8"
            : "flex flex-col gap-5"
        }
      >
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-sm font-semibold text-admin-foreground">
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
                  <Input tone="admin"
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

            <div className="flex flex-col gap-4">
              <Field
                label={t("form.fields.title")}
                htmlFor="classified-title"
                error={fieldError(errors.title?.message ?? state.errors?.title)}
                vinApplied={isVinApplied("title")}
              >
                <Input tone="admin"
                  id="classified-title"
                  className={vinRingClass(isVinApplied("title"))}
                  {...register("title", {
                    onChange: () => clearVinApplied("title"),
                  })}
                />
              </Field>
              <Field
                label={t("form.fields.vin")}
                htmlFor="classified-vin"
                error={fieldError(errors.vin?.message ?? state.errors?.vin)}
              >
                <Controller
                  control={control}
                  name="vin"
                  render={({ field }) => (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input tone="admin"
                        id="classified-vin"
                        maxLength={17}
                        name={field.name}
                        value={field.value}
                        onBlur={field.onBlur}
                        placeholder={t("form.fields.vinPlaceholder")}
                        className="uppercase sm:flex-1"
                        onChange={(event) => {
                          field.onChange(
                            event.target.value.toUpperCase().replace(/\s+/g, ""),
                          );
                          setVinFeedback(null);
                        }}
                      />
                      <Button
                        type="button"
                        variant="admin-outline"
                        className="shrink-0 whitespace-nowrap border-admin-border"
                        disabled={!vinReady || isDecodingVin}
                        onClick={handleDecodeVin}
                      >
                        {isDecodingVin ? (
                          <LoaderCircle
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ScanSearch className="size-4" aria-hidden="true" />
                        )}
                        {isDecodingVin ? t("form.vin.decoding") : t("form.vin.decode")}
                      </Button>
                    </div>
                  )}
                />
              </Field>

              {vinFeedback && (
                <div
                  role={vinFeedback.kind === "decoded" ? "status" : "alert"}
                  className={
                    vinFeedback.kind === "decoded"
                      ? "rounded-lg border border-admin-border bg-admin-hover-soft/40 px-3 py-2 text-xs text-muted-foreground"
                      : "rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  }
                >
                  {vinFeedback.kind === "error" &&
                    (vinFeedback.code === "INVALID_VIN"
                      ? t("form.vin.errors.INVALID_VIN")
                      : vinFeedback.code === "UNAUTHORIZED"
                        ? t("form.errors.UNAUTHORIZED")
                        : t("form.vin.errors.DECODE_FAILED"))}

                  {vinFeedback.kind === "empty" && t("form.vin.empty")}

                  {vinFeedback.kind === "decoded" &&
                    t("form.vin.applied", { count: vinFeedback.applied })}

                  {pendingVinConflicts && (
                    <div className="flex flex-col gap-2">
                      <span className="font-semibold">{t("form.vin.conflicts")}</span>
                      <ul className="list-disc space-y-0.5 pl-4">
                        {pendingVinConflicts.conflicts.map((conflict) => (
                          <li key={conflict.field}>
                            {t("form.vin.conflictItem", {
                              field: vinFieldLabel(conflict.field),
                              current: conflict.current,
                              decoded: conflict.decoded,
                            })}
                          </li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant="admin-outline"
                          className="border-admin-border"
                          onClick={() =>
                            applyVinConflicts(
                              pendingVinConflicts.data,
                              pendingVinConflicts.warnings,
                            )
                          }
                        >
                          {t("form.vin.apply")}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="admin-ghost"
                          onClick={() => setVinFeedback(null)}
                        >
                          {t("form.vin.dismiss")}
                        </Button>
                      </div>
                    </div>
                  )}

                  {"warnings" in vinFeedback &&
                    vinFeedback.warnings.includes("INCOMPLETE_DATA") && (
                      <p className="mt-1">{t("form.vin.warnings.INCOMPLETE_DATA")}</p>
                    )}
                </div>
              )}
            </div>

            <Field
              label={t("form.fields.description")}
              htmlFor="classified-description"
              error={fieldError(
                errors.description?.message ?? state.errors?.description,
              )}
              vinApplied={isVinApplied("description")}
            >
              <textarea
                id="classified-description"
                rows={3}
                className={`min-h-20 w-full rounded-lg border border-admin-border bg-transparent px-2.5 py-2 text-sm text-admin-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-admin-focus focus-visible:ring-3 focus-visible:ring-admin-focus ${vinRingClass(isVinApplied("description"))}`}
                {...register("description", {
                  onChange: () => clearVinApplied("description"),
                })}
              />
            </Field>
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-sm font-semibold text-admin-foreground">
              {t("form.sections.taxonomy")}
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="makeId"
                render={({ field }) => (
                  <OptionSelect
                    label={t("form.fields.make")}
                    value={String(field.value)}
                    vinApplied={isVinApplied("make")}
                    onChange={(value) => {
                      field.onChange(Number(value));
                      setValue("modelId", 0);
                      setValue("modelVariantId", null);
                      clearVinApplied("make", "model", "trim");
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
                    vinApplied={isVinApplied("model")}
                    onChange={(value) => {
                      field.onChange(Number(value));
                      setValue("modelVariantId", null);
                      clearVinApplied("model", "trim");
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
                    vinApplied={isVinApplied("trim")}
                    onChange={(value) => {
                      field.onChange(value === "none" ? null : Number(value));
                      clearVinApplied("trim");
                    }}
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

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-sm font-semibold text-admin-foreground">
              {t("form.sections.specs")}
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label={t("form.fields.year")}
                htmlFor="classified-year"
                error={fieldError(errors.year?.message ?? state.errors?.year)}
                vinApplied={isVinApplied("year")}
              >
                <Input tone="admin"
                  id="classified-year"
                  type="number"
                  className={vinRingClass(isVinApplied("year"))}
                  {...register("year", {
                    valueAsNumber: true,
                    onChange: () => clearVinApplied("year"),
                  })}
                />
              </Field>
              <Field
                label={t("form.fields.odoReading")}
                htmlFor="classified-odo"
                error={fieldError(
                  errors.odoReading?.message ?? state.errors?.odoReading,
                )}
              >
                <Input tone="admin"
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
                <Input tone="admin"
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
                vinApplied={isVinApplied("doors")}
              >
                <Input tone="admin"
                  id="classified-doors"
                  type="number"
                  min={1}
                  max={6}
                  className={vinRingClass(isVinApplied("doors"))}
                  {...register("doors", {
                    valueAsNumber: true,
                    onChange: () => clearVinApplied("doors"),
                  })}
                />
              </Field>
              <Field
                label={t("form.fields.seats")}
                htmlFor="classified-seats"
                error={fieldError(errors.seats?.message ?? state.errors?.seats)}
                vinApplied={isVinApplied("seats")}
              >
                <Input tone="admin"
                  id="classified-seats"
                  type="number"
                  min={1}
                  max={9}
                  className={vinRingClass(isVinApplied("seats"))}
                  {...register("seats", {
                    valueAsNumber: true,
                    onChange: () => clearVinApplied("seats"),
                  })}
                />
              </Field>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Field
                    label={t("form.fields.status")}
                    htmlFor="classified-status"
                    error={fieldError(errors.status?.message ?? state.errors?.status)}
                  >
                    <Select
                      value={field.value}
                      items={statusOptions.map((value) => ({
                        value,
                        label:
                          value === "LIVE"
                            ? t("filters.live")
                            : value === "DRAFT"
                              ? t("filters.draft")
                              : t("filters.sold"),
                      }))}
                      onValueChange={(next) => {
                        if (next === null) return;
                        field.onChange(next);
                      }}
                    >
                      <SelectTrigger tone="admin"
                        id="classified-status"
                        className="w-full border-admin-border bg-admin-canvas"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent tone="admin">
                        {statusOptions.map((value) => (
                          <SelectItem key={value} value={value}>
                            {value === "LIVE"
                              ? t("filters.live")
                              : value === "DRAFT"
                                ? t("filters.draft")
                                : t("filters.sold")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                {
                  id: "classified-odo-unit",
                  name: "odoUnit" as const,
                  label: t("form.fields.odoUnit"),
                  values: odoUnitValues,
                  vinField: null,
                },
                {
                  id: "classified-body-type",
                  name: "bodyType" as const,
                  label: t("form.fields.bodyType"),
                  values: bodyTypeValues,
                  vinField: "bodyType" as const,
                },
                {
                  id: "classified-fuel-type",
                  name: "fuelType" as const,
                  label: t("form.fields.fuelType"),
                  values: fuelTypeValues,
                  vinField: "fuelType" as const,
                },
                {
                  id: "classified-transmission",
                  name: "transmission" as const,
                  label: t("form.fields.transmission"),
                  values: transmissionValues,
                  vinField: "transmission" as const,
                },
                {
                  id: "classified-drivetrain",
                  name: "drivetrain" as const,
                  label: t("form.fields.drivetrain"),
                  values: drivetrainValues,
                  vinField: "drivetrain" as const,
                },
                {
                  id: "classified-color",
                  name: "color" as const,
                  label: t("form.fields.color"),
                  values: colorValues,
                  vinField: null,
                },
              ].map((item) => {
                const vinField = item.vinField;
                const vinApplied = vinField !== null && isVinApplied(vinField);

                return (
                  <Field
                    key={item.name}
                    label={item.label}
                    htmlFor={item.id}
                    vinApplied={vinApplied}
                  >
                    <Controller
                      control={control}
                      name={item.name}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          items={enumOptions(item.values)}
                          onValueChange={(next) => {
                            if (next === null) return;
                            field.onChange(next);
                            if (vinField !== null) clearVinApplied(vinField);
                          }}
                        >
                          <SelectTrigger tone="admin"
                            id={item.id}
                            className={`w-full border-admin-border bg-admin-canvas ${vinRingClass(vinApplied)}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent tone="admin">
                            {enumOptions(item.values).map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>
                );
              })}
            </div>

            <Field
              label={t("form.fields.features")}
              htmlFor="classified-features"
              error={fieldError(
                errors.featuresText?.message ?? state.errors?.features,
              )}
              vinApplied={isVinApplied("features")}
            >
              <textarea
                id="classified-features"
                rows={2}
                placeholder={t("form.fields.featuresPlaceholder")}
                className={`min-h-16 w-full rounded-lg border border-admin-border bg-transparent px-2.5 py-2 text-sm text-admin-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-admin-focus focus-visible:ring-3 focus-visible:ring-admin-focus ${vinRingClass(isVinApplied("features"))}`}
                {...register("featuresText", {
                  onChange: () => clearVinApplied("features"),
                })}
              />
            </Field>
          </fieldset>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-3 rounded-xl border border-admin-border bg-admin-surface/60 p-3 lg:p-4">
          <legend className="mb-1 text-sm font-semibold text-admin-foreground">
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

          <div className="flex flex-col gap-1">
            <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-medium text-admin-foreground">
              <input
                type="checkbox"
                checked={compressImages}
                onChange={(event) => setCompressImages(event.target.checked)}
                className="size-4 accent-admin-focus"
              />
              {t("form.compressImages")}
            </label>
            <p className="text-[10px] text-muted-foreground">
              {t("form.compressHint")}
            </p>
          </div>

          {mainImage && (
            <div className="flex flex-col gap-2 rounded-lg border border-admin-border bg-admin-canvas/60 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-admin-nav-active/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-admin-accent-ink uppercase">
                  {t("form.mainImage")}
                </span>
              </div>

              <div className="relative aspect-video w-full overflow-hidden rounded-md border border-admin-border bg-admin-hover-soft/40">
                <ImagePreview
                  src={mainImage.previewUrl ?? mainImage.src}
                  alt={mainImage.alt.trim()}
                  emptyLabel={t("form.imagePreviewEmpty")}
                  invalidLabel={t("form.imagePreviewInvalid")}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  className={`inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md border border-admin-border px-2.5 py-1.5 text-xs font-medium text-admin-foreground transition-colors hover:bg-admin-hover-soft ${
                    isImageUploading(mainImage)
                      ? "pointer-events-none opacity-60"
                      : ""
                  }`}
                >
                  {isImageUploading(mainImage) ? (
                    <LoaderCircle
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Upload className="size-3.5" aria-hidden="true" />
                  )}
                  {isImageUploading(mainImage)
                    ? imageStageLabel(mainImage.stage)
                    : mainImage.src !== ""
                      ? t("form.imageUpload.replace")
                      : t("form.imageUpload.choose")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="sr-only"
                    disabled={isImageUploading(mainImage)}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) {
                        void uploadImageFile(mainImage.key, file, {
                          id: mainImage.id,
                          src: mainImage.src,
                          previewUrl: mainImage.previewUrl,
                        });
                      }
                    }}
                  />
                </label>
                {renderImageStatus(mainImage, mainImageIndex)}
                {mainImage.error && (
                  <p role="alert" className="text-[10px] text-destructive">
                    {imageUploadError(mainImage.error)}
                  </p>
                )}
              </div>

              <Input tone="admin"
                value={mainImage.alt}
                onChange={(event) =>
                  updateImage(mainImageIndex, { alt: event.target.value })
                }
                placeholder={t("form.imageAlt")}
                aria-label={`${t("form.imageAlt")} ${mainImageIndex + 1}`}
              />

              {renderImageActions(mainImage, mainImageIndex)}
            </div>
          )}

          {secondaryImages.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                {t("form.otherImages")}
              </p>

              <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 2xl:grid-cols-3">
                {secondaryImages.map(({ image, index }) => (
                  <div
                    key={image.key}
                    className="flex min-w-0 gap-2 rounded-lg border border-admin-border bg-admin-canvas/60 p-2"
                  >
                    <div className="relative aspect-square w-16 shrink-0 overflow-hidden rounded border border-admin-border bg-admin-hover-soft/40">
                      <ImagePreview
                        src={image.previewUrl ?? image.src}
                        alt={image.alt.trim()}
                        emptyLabel={t("form.imagePreviewEmpty")}
                        invalidLabel={t("form.imagePreviewInvalid")}
                        loading="lazy"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <label
                        className={`inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md border border-admin-border px-2 py-1 text-[10px] font-medium text-admin-foreground transition-colors hover:bg-admin-hover-soft ${
                          isImageUploading(image)
                            ? "pointer-events-none opacity-60"
                            : ""
                        }`}
                      >
                        {isImageUploading(image) ? (
                          <LoaderCircle
                            className="size-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Upload className="size-3" aria-hidden="true" />
                        )}
                        {isImageUploading(image)
                          ? imageStageLabel(image.stage)
                          : image.src !== ""
                            ? t("form.imageUpload.replace")
                            : t("form.imageUpload.choose")}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          className="sr-only"
                          disabled={isImageUploading(image)}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) {
                              void uploadImageFile(image.key, file, {
                                id: image.id,
                                src: image.src,
                                previewUrl: image.previewUrl,
                              });
                            }
                          }}
                        />
                      </label>
                      {renderImageStatus(image, index)}
                      {image.error && (
                        <p role="alert" className="text-[10px] text-destructive">
                          {imageUploadError(image.error)}
                        </p>
                      )}
                      <Input tone="admin"
                        value={image.alt}
                        onChange={(event) =>
                          updateImage(index, { alt: event.target.value })
                        }
                        placeholder={t("form.imageAlt")}
                        aria-label={`${t("form.imageAlt")} ${index + 1}`}
                      />

                      {renderImageActions(image, index)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-admin-accent-ink/70 bg-admin-surface px-2.5 text-[0.8rem] font-medium text-admin-accent-ink transition-colors hover:bg-admin-hover-soft focus-within:border-admin-focus focus-within:ring-3 focus-within:ring-admin-focus ${
                images.length >= MAX_CLASSIFIED_IMAGES
                  ? "pointer-events-none opacity-50"
                  : ""
              }`}
              aria-disabled={images.length >= MAX_CLASSIFIED_IMAGES}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("form.addImages")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                multiple
                disabled={images.length >= MAX_CLASSIFIED_IMAGES}
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  handleImageFiles(files);
                }}
              />
            </label>
            <span className="text-[10px] tabular-nums text-muted-foreground">
              {images.length} / {MAX_CLASSIFIED_IMAGES}
            </span>
          </div>
        </fieldset>
      </div>

      <div className="mt-auto flex flex-row justify-end gap-2">
        {hasImageErrors && (
          <p
            role="alert"
            className="mr-auto self-center text-xs font-medium text-destructive"
          >
            {t("form.imageUpload.resolveErrors")}
          </p>
        )}
        {onCancel && (
          <Button
            type="button"
            variant="admin-outline"
            className="border-admin-border"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            {t("form.cancel")}
          </Button>
        )}
        <Button variant="admin" type="submit" disabled={isSubmitting || hasImageErrors} className="gap-1.5">
          {isSubmitting ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {isSubmitting
            ? mode === "edit"
              ? t("form.saving")
              : t("form.submitting")
            : mode === "edit"
              ? t("form.save")
              : t("form.submit")}
        </Button>
      </div>
    </form>
  );
}

function OptionSelect({
  label,
  value,
  onChange,
  options,
  vinApplied = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  vinApplied?: boolean | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        {vinApplied && <VinBadge />}
      </div>
      <Select value={value} onValueChange={(next) => onChange(String(next))}>
        <SelectTrigger tone="admin"
          className={`w-full border-admin-border bg-admin-canvas ${vinRingClass(vinApplied)}`}
        >
          <span className="truncate text-left">
            {options.find((option) => option.value === value)?.label ??
              options[0]?.label ??
              ""}
          </span>
        </SelectTrigger>
        <SelectContent tone="admin">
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

function ImagePreview({
  src,
  alt,
  emptyLabel,
  invalidLabel,
  loading = "eager",
}: {
  src: string;
  alt: string;
  emptyLabel: string;
  invalidLabel: string;
  loading?: "eager" | "lazy";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const value = src.trim();
  const isSupported =
    /^https?:\/\//i.test(value) || /^\/[^\s]*$/.test(value) || /^blob:/i.test(value);
  const showFallback = !isSupported || failedSrc === value;

  if (showFallback) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-muted-foreground">
        <ImageIcon className="size-6" aria-hidden="true" />
        <span className="text-[10px] leading-tight">
          {isSupported ? invalidLabel : emptyLabel}
        </span>
      </div>
    );
  }

  return (
    <Image
      src={value}
      alt={alt}
      fill
      sizes="160px"
      loading={loading}
      unoptimized={/^https?:\/\//i.test(value) || /^blob:/i.test(value)}
      className="object-cover"
      onError={() => setFailedSrc(value)}
    />
  );
}

