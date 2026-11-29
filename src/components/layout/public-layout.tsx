import React from "react";
import { PublicHeader } from "@/components/layout/header";
import { ContactBanner } from "@/components/layout/contact-banner";
import { PublicFooter } from "@/components/layout/footer";

interface PublicLayoutProps {
  children: React.ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 w-full pb-8">
        {children}
      </main>
      <ContactBanner />
      <PublicFooter />
    </div>
  );
}



