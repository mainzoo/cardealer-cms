import type {
  BodyType,
  Drivetrain,
  FuelType,
  Transmission,
} from "@prisma/client";

const VIN_LENGTH = 17;
/** VIN estándar: 17 alfanuméricos sin I, O ni Q. */
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

const VPIC_BASE_URL =
  "https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues";
const FETCH_TIMEOUT_MS = 8000;

export function normalizeVin(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidVin(value: string): boolean {
  const normalized = normalizeVin(value);

  return normalized.length === VIN_LENGTH && VIN_PATTERN.test(normalized);
}

export interface VinDecodedData {
  year: number | null;
  makeName: string | null;
  modelName: string | null;
  trimName: string | null;
  bodyType: BodyType | null;
  doors: number | null;
  seats: number | null;
  fuelType: FuelType | null;
  transmission: Transmission | null;
  drivetrain: Drivetrain | null;
  engineCylinders: number | null;
  displacementLiters: number | null;
  engineHorsepower: number | null;
  engineModel: string | null;
  manufacturer: string | null;
  vehicleType: string | null;
  plantCity: string | null;
  plantCountry: string | null;
  /** Códigos de seguridad detectados por vPIC. */
  safety: string[];
}

export interface VinDecodeResult {
  success: boolean;
  vin: string;
  data: VinDecodedData;
  /** Códigos localizables de aviso (datos incompletos de vPIC). */
  warnings: string[];
  /** Código localizable del fallo (VIN inválido o servicio caído). */
  error: "INVALID_VIN" | "DECODE_FAILED" | null;
}

const EMPTY_DATA: VinDecodedData = {
  year: null,
  makeName: null,
  modelName: null,
  trimName: null,
  bodyType: null,
  doors: null,
  seats: null,
  fuelType: null,
  transmission: null,
  drivetrain: null,
  engineCylinders: null,
  displacementLiters: null,
  engineHorsepower: null,
  engineModel: null,
  manufacturer: null,
  vehicleType: null,
  plantCity: null,
  plantCountry: null,
  safety: [],
};

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function mapBodyType(value: string | null): BodyType | null {
  if (!value) return null;

  const normalized = value.toLowerCase();

  if (normalized.includes("minivan")) return "MINIVAN";
  if (normalized.includes("van")) return "VAN";
  if (normalized.includes("sport utility") || normalized.includes("suv")) {
    return "SUV";
  }
  if (
    normalized.includes("pickup") ||
    normalized.includes("truck") ||
    normalized.includes("chassis")
  ) {
    return "TRUCK";
  }
  if (normalized.includes("convertible") || normalized.includes("cabriolet")) {
    return "CONVERTIBLE";
  }
  if (normalized.includes("coupe")) return "COUPE";
  if (normalized.includes("hatchback") || normalized.includes("liftback")) {
    return "HATCHBACK";
  }
  if (normalized.includes("wagon")) return "WAGON";
  if (normalized.includes("sedan") || normalized.includes("saloon")) {
    return "SEDAN";
  }

  return null;
}

function mapFuelType(value: string | null): FuelType | null {
  if (!value) return null;

  const normalized = value.toLowerCase();

  if (normalized.includes("plug")) return "PLUG_IN_HYBRID";
  if (normalized.includes("electric")) return "ELECTRIC";
  if (normalized.includes("diesel")) return "DIESEL";
  if (normalized.includes("hybrid")) return "HYBRID";
  if (normalized.includes("gasoline") || normalized.includes("gas")) {
    return "GASOLINE";
  }

  return null;
}

function mapTransmission(value: string | null): Transmission | null {
  if (!value) return null;

  const normalized = value.toLowerCase();

  if (normalized.includes("manual")) return "MANUAL";
  if (
    normalized.includes("automatic") ||
    normalized.includes("auto") ||
    normalized.includes("cvt")
  ) {
    return "AUTOMATIC";
  }

  return null;
}

function mapDrivetrain(value: string | null): Drivetrain | null {
  if (!value) return null;

  const normalized = value.toLowerCase();

  if (
    normalized.includes("4wd") ||
    normalized.includes("4x4") ||
    normalized.includes("four wheel") ||
    normalized.includes("four-wheel")
  ) {
    return "FOUR_WD";
  }
  if (
    normalized.includes("awd") ||
    normalized.includes("all wheel") ||
    normalized.includes("all-wheel")
  ) {
    return "AWD";
  }
  if (
    normalized.includes("fwd") ||
    normalized.includes("front wheel") ||
    normalized.includes("front-wheel")
  ) {
    return "FWD";
  }
  if (
    normalized.includes("rwd") ||
    normalized.includes("rear wheel") ||
    normalized.includes("rear-wheel")
  ) {
    return "RWD";
  }

  return null;
}

function readFirstResult(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }

  const results = (payload as { Results?: unknown }).Results;

  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }

  const [first] = results;

  if (typeof first !== "object" || first === null || Array.isArray(first)) {
    return null;
  }

  return first as Record<string, unknown>;
}

function parseYear(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;

  const parsed = Number(value);
  const currentYear = new Date().getFullYear();

  return Number.isInteger(parsed) &&
    parsed >= 1900 &&
    parsed <= currentYear + 1
    ? parsed
    : null;
}

function parseDoors(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;

  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 6 ? parsed : null;
}

function parseIntInRange(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;

  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : null;
}

function parseFloatInRange(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }

  return Math.round(parsed * 100) / 100;
}

function parseHorsepower(value: unknown): number | null {
  const parsed = parseFloatInRange(value, 1, 2000);

  return parsed === null ? null : Math.round(parsed);
}

function hasFeature(value: unknown): boolean {
  const normalized = text(value)?.toLowerCase();

  if (!normalized) return false;

  return (
    !normalized.startsWith("not applicable") &&
    !normalized.startsWith("not available")
  );
}

function mapSafety(row: Record<string, unknown>): string[] {
  const safety: string[] = [];

  if (hasFeature(row.ABS)) safety.push("ABS");
  if (hasFeature(row.ESC)) safety.push("ESC");
  if (hasFeature(row.AirBagLocFront)) safety.push("AIRBAGS");
  if (hasFeature(row.SeatBeltsAll)) safety.push("SEAT_BELTS");

  return safety;
}

function failure(
  vin: string,
  error: VinDecodeResult["error"],
): VinDecodeResult {
  return { success: false, vin, data: EMPTY_DATA, warnings: [], error };
}

/**
 * Consulta la API pública NHTSA vPIC. Nunca lanza: cualquier fallo de red,
 * HTTP o JSON se traduce a un resultado tipado.
 */
export async function decodeVin(rawVin: string): Promise<VinDecodeResult> {
  const vin = normalizeVin(rawVin);

  if (!isValidVin(vin)) {
    return failure(vin, "INVALID_VIN");
  }

  try {
    const response = await fetch(
      `${VPIC_BASE_URL}/${encodeURIComponent(vin)}?format=json`,
      {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return failure(vin, "DECODE_FAILED");
    }

    const payload: unknown = await response.json();
    const row = readFirstResult(payload);

    if (!row) {
      return failure(vin, "DECODE_FAILED");
    }

    const warnings: string[] = [];
    const errorCode = text(row.ErrorCode);

    if (
      errorCode &&
      errorCode
        .split(",")
        .map((code) => code.trim())
        .some((code) => code !== "0" && code !== "")
    ) {
      warnings.push("INCOMPLETE_DATA");
    }

    const bodyClass = text(row.BodyClass);

    const data: VinDecodedData = {
      year: parseYear(row.ModelYear),
      makeName: text(row.Make),
      modelName: text(row.Model),
      trimName: text(row.Trim),
      bodyType: mapBodyType(bodyClass),
      doors: parseDoors(row.Doors),
      seats: parseIntInRange(row.Seats, 1, 9),
      fuelType: mapFuelType(text(row.FuelTypePrimary)),
      transmission: mapTransmission(text(row.TransmissionStyle)),
      drivetrain: mapDrivetrain(text(row.DriveType)),
      engineCylinders: parseIntInRange(row.EngineCylinders, 1, 16),
      displacementLiters: parseFloatInRange(row.DisplacementL, 0.1, 12),
      engineHorsepower: parseHorsepower(row.EngineHP),
      engineModel: text(row.EngineModel),
      manufacturer: text(row.Manufacturer),
      vehicleType: text(row.VehicleType),
      plantCity: text(row.PlantCity),
      plantCountry: text(row.PlantCountry),
      safety: mapSafety(row),
    };

    return { success: true, vin, data, warnings, error: null };
  } catch (error) {
    console.error("[vin-decoder] vPIC request failed", error);
    return failure(vin, "DECODE_FAILED");
  }
}
