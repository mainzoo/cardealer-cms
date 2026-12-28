"use client";

import { AdminTablePagination } from "@/components/admin/admin-table-pagination";

interface LocationsPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
}

export function LocationsPagination({
  page,
  totalPages,
  totalItems,
}: LocationsPaginationProps) {
  return (
    <AdminTablePagination
      namespace="Admin.settings.locations.pagination"
      page={page}
      totalPages={totalPages}
      totalItems={totalItems}
    />
  );
}
