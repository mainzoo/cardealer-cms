"use client";

import { AdminTablePagination } from "@/components/admin/admin-table-pagination";

interface ReservationsPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
}

export function ReservationsPagination({
  page,
  totalPages,
  totalItems,
}: ReservationsPaginationProps) {
  return (
    <AdminTablePagination
      namespace="Admin.reservations.pagination"
      page={page}
      totalPages={totalPages}
      totalItems={totalItems}
    />
  );
}
