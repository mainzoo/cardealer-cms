export const CLASSIFIED_SORT_VALUES = [
  "created_desc",
  "created_asc",
  "location_asc",
] as const;

export type ClassifiedSort = (typeof CLASSIFIED_SORT_VALUES)[number];

export const DEFAULT_CLASSIFIED_SORT: ClassifiedSort = "created_desc";

export const UNASSIGNED_LOCATION_FILTER = "unassigned";

export function isClassifiedSort(value: string): value is ClassifiedSort {
  return (CLASSIFIED_SORT_VALUES as readonly string[]).includes(value);
}
