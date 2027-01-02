export const instant = false;

import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

interface NotAvailablePageProps {
  params: Promise<{ locale: string }>;
}

export default async function NotAvailablePage({ params }: NotAvailablePageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("NotAvailable");

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <div className="flex flex-col items-center justify-center gap-6 py-16 px-4 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <AlertCircle className="size-10" />
        </div>
        <div className="flex flex-col gap-2 max-w-md">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            nativeButton={false}
            render={<Link href={routes.home} />}
          >
            {t("backToHome")}
          </Button>
          <Button
            className="w-full sm:w-auto"
            nativeButton={false}
            render={<Link href={routes.inventory} />}
          >
            {t("browseInventory")}
          </Button>
        </div>
      </div>
    </div>
  );
}

