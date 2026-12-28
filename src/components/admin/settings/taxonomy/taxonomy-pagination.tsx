"use client";

import { AdminTablePagination } from "@/components/admin/admin-table-pagination";

interface TaxonomyPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
}

export function TaxonomyPagination({
  page,
  totalPages,
  totalItems,
}: TaxonomyPaginationProps) {
  return (
    <AdminTablePagination
      namespace="Admin.settings.taxonomy.pagination"
      page={page}
      totalPages={totalPages}
      totalItems={totalItems}
    />
  );
}
