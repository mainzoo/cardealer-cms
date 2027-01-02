"use client";

import { AdminTablePagination } from "@/components/admin/admin-table-pagination";

interface ClassifiedsPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
}

export function ClassifiedsPagination({
  page,
  totalPages,
  totalItems,
}: ClassifiedsPaginationProps) {
  return (
    <AdminTablePagination
      namespace="Admin.classifieds.pagination"
      page={page}
      totalPages={totalPages}
      totalItems={totalItems}
    />
  );
}
