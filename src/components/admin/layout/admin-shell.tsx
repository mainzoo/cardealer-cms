"use client";

import React, { useState } from "react";
import { AdminSidebar } from "@/components/admin/layout/admin-sidebar";
import { AdminTopbar } from "@/components/admin/layout/admin-topbar";

interface AdminShellProps {
  children: React.ReactNode;
  userEmail?: string | undefined;
}

/**
 * Contenedor del área protegida: sidebar colapsable en escritorio, `Sheet` en
 * móvil y topbar con tema/idioma/cierre de sesión.
 */
export function AdminShell({ children, userEmail }: AdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div
      data-admin-theme="true"
      className="flex min-h-screen flex-col bg-admin-canvas text-admin-foreground lg:flex-row"
    >
      <AdminSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onMobileOpenChange={setMobileOpen}
        userEmail={userEmail}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((value) => !value)}
          onOpenMobile={() => setMobileOpen(true)}
        />
        <main className="w-full flex-1">{children}</main>
      </div>
    </div>
  );
}
