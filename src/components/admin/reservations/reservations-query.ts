import type { ReservationStatus } from "@prisma/client";

/**
 * Valores de filtro de estado aceptados por el listado administrativo.
 * `ALL` no se envía a Prisma: representa la ausencia del parámetro `status`.
 */
export const RESERVATION_STATUS_VALUES = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const satisfies readonly ReservationStatus[];

export type ReservationStatusFilter = ReservationStatus | "ALL";

export const RESERVATION_SORT_VALUES = [
  "scheduled_asc",
  "scheduled_desc",
  "created_desc",
  "created_asc",
] as const;

export type ReservationSort = (typeof RESERVATION_SORT_VALUES)[number];

export const DEFAULT_RESERVATION_SORT: ReservationSort = "scheduled_asc";
export const RESERVATIONS_PAGE_SIZE = 10;
export const RESERVATIONS_QUERY_MAX_LENGTH = 120;

export function isReservationStatus(value: string): value is ReservationStatus {
  return (RESERVATION_STATUS_VALUES as readonly string[]).includes(value);
}

export function isReservationSort(value: string): value is ReservationSort {
  return (RESERVATION_SORT_VALUES as readonly string[]).includes(value);
}

export type ReservationQueryPatch = Record<string, string | number | null>;

/**
 * Construye un href conservando el pathname localizado (por eso recibe el
 * pathname de `@/i18n/navigation`) y el resto de query params vigentes.
 *
 * - `null` o cadena vacía eliminan el parámetro.
 * - El resto se serializa tal cual.
 */
export function buildReservationsHref(
  pathname: string,
  searchParams: URLSearchParams,
  patch: ReservationQueryPatch,
): string {
  const params = new URLSearchParams(searchParams.toString());

  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === "") {
      params.delete(key);
      continue;
    }

    params.set(key, String(value));
  }

  const query = params.toString();

  return query === "" ? pathname : `${pathname}?${query}`;
}
