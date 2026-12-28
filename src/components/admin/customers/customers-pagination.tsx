"use client";

import { AdminTablePagination } from "@/components/admin/admin-table-pagination";

interface CustomersPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
}

export function CustomersPagination({
  page,
  totalPages,
  totalItems,
}: CustomersPaginationProps) {
  return (
    <AdminTablePagination
      namespace="Admin.customers.pagination"
      page={page}
      totalPages={totalPages}
      totalItems={totalItems}
    />
  );
}
