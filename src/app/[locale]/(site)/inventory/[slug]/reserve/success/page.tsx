export const instant = false;

import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";

interface ReserveSuccessPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export default async function ReserveSuccessPage({
  params,
}: ReserveSuccessPageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Reserve");

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 pt-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 rounded-2xl border border-inventory-border bg-inventory p-10 text-center text-inventory-foreground shadow-sm">
        <div className="flex size-16 items-center justify-center rounded-full border border-mv-cyan-dark/30 bg-mv-cyan-lighter/50 text-mv-cyan-dark dark:border-mv-cyan/40 dark:bg-mv-cyan/15 dark:text-mv-cyan">
          <CheckCircle2 className="size-8" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {t("success.title")}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t("success.description")}
          </p>
        </div>
        <div className="flex w-full flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
          <Button
            className="w-full bg-mv-cyan font-semibold text-mv-black shadow-md shadow-mv-cyan/20 hover:bg-mv-cyan-light sm:w-auto"
            nativeButton={false}
            render={<Link href={routes.singleClassified(slug)} />}
          >
            {t("success.backToVehicle")}
          </Button>
          <Button
            variant="outline"
            className="w-full border-mv-cyan-dark/50 bg-transparent text-mv-cyan-dark hover:bg-mv-cyan-lighter/40 dark:border-mv-cyan/50 dark:bg-transparent dark:text-mv-cyan dark:hover:bg-mv-cyan/15 sm:w-auto"
            nativeButton={false}
            render={<Link href={routes.inventory} />}
          >
            {t("success.browseInventory")}
          </Button>
        </div>
      </div>
    </div>
  );
}
