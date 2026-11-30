import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

export function EndButtons() {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
      <Button
        variant="outline"
        className="w-full sm:w-auto"
        render={<Link href={routes.home} />}
      >
        Back to Home
      </Button>
      <Button
        className="w-full sm:w-auto"
        render={<Link href={routes.inventory} />}
      >
        Browse Inventory
      </Button>
    </div>
  );
}
