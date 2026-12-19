import type { CustomerStatus } from "@prisma/client";

/**
 * Valores de filtro de estado aceptados por el listado administrativo.
 * `ALL` no se envía a Prisma: representa la ausencia del parámetro `status`.
 */
export const CUSTOMER_STATUS_VALUES = [
  "INTERESTED",
  "CONTACTED",
  "PURCHASED",
  "COLD",
] as const satisfies readonly CustomerStatus[];

export type CustomerStatusFilter = CustomerStatus | "ALL";

export const CUSTOMER_SORT_VALUES = [
  "created_desc",
  "created_asc",
  "name_asc",
  "status_asc",
] as const;

export type CustomerSort = (typeof CUSTOMER_SORT_VALUES)[number];

export const DEFAULT_CUSTOMER_SORT: CustomerSort = "created_desc";
export const CUSTOMERS_PAGE_SIZE = 10;
export const CUSTOMERS_QUERY_MAX_LENGTH = 120;

export function isCustomerStatus(value: string): value is CustomerStatus {
  return (CUSTOMER_STATUS_VALUES as readonly string[]).includes(value);
}

export function isCustomerSort(value: string): value is CustomerSort {
  return (CUSTOMER_SORT_VALUES as readonly string[]).includes(value);
}

export type CustomerQueryPatch = Record<string, string | number | null>;

/**
 * Construye un href conservando el pathname localizado (por eso recibe el
 * pathname de `@/i18n/navigation`) y el resto de query params vigentes.
 *
 * - `null` o cadena vacía eliminan el parámetro.
 * - El resto se serializa tal cual.
 */
export function buildCustomersHref(
  pathname: string,
  searchParams: URLSearchParams,
  patch: CustomerQueryPatch,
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
