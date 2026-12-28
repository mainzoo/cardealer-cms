"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateCustomerProfileAction,
  type CustomerProfileActionState,
} from "@/app/actions/customer-profile.action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";

export interface EditableCustomer {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
}

interface EditCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: EditableCustomer;
}

export function EditCustomerDialog({
  open,
  onOpenChange,
  customer,
}: EditCustomerDialogProps) {
  const t = useTranslations("Admin.customers");
  const router = useRouter();
  const [firstName, setFirstName] = useState(customer.firstName);
  const [lastName, setLastName] = useState(customer.lastName);
  const [email, setEmail] = useState(customer.email);
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [state, setState] = useState<CustomerProfileActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const errorMessage = (): string | null => {
    if (state === null || state.success) return null;

    switch (state.message) {
      case "DUPLICATE_EMAIL":
        return t("edit.errors.DUPLICATE_EMAIL");
      case "INVALID_INPUT":
        return t("edit.errors.INVALID_INPUT");
      case "NOT_FOUND":
        return t("edit.errors.NOT_FOUND");
      case "UNAUTHORIZED":
        return t("edit.errors.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("edit.errors.FORBIDDEN");
      case "ERROR":
      default:
        return t("edit.errors.ERROR");
    }
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    setState(null);

    const formData = new FormData();
    formData.append("id", String(customer.id));
    formData.append("firstName", firstName);
    formData.append("lastName", lastName);
    formData.append("email", email);
    formData.append("phone", phone);

    startTransition(async () => {
      const result = await updateCustomerProfileAction(formData);
      setState(result);

      if (result.success) {
        router.refresh();
      }
    });
  };

  const message = errorMessage();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent tone="admin" className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("edit.title")}</SheetTitle>
          <SheetDescription>{t("edit.description")}</SheetDescription>
        </SheetHeader>

        <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4 px-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`customer-first-name-${customer.id}`} className="text-xs font-medium text-muted-foreground">
              {t("edit.fields.firstName")}
            </label>
            <Input tone="admin"
              id={`customer-first-name-${customer.id}`}
              name="firstName"
              autoComplete="given-name"
              value={firstName}
              maxLength={80}
              disabled={isPending}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`customer-last-name-${customer.id}`} className="text-xs font-medium text-muted-foreground">
              {t("edit.fields.lastName")}
            </label>
            <Input tone="admin"
              id={`customer-last-name-${customer.id}`}
              name="lastName"
              autoComplete="family-name"
              value={lastName}
              maxLength={80}
              disabled={isPending}
              onChange={(event) => setLastName(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`customer-email-${customer.id}`} className="text-xs font-medium text-muted-foreground">
              {t("edit.fields.email")}
            </label>
            <Input tone="admin"
              id={`customer-email-${customer.id}`}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              maxLength={200}
              disabled={isPending}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`customer-phone-${customer.id}`} className="text-xs font-medium text-muted-foreground">
              {t("edit.fields.phone")}
            </label>
            <Input tone="admin"
              id={`customer-phone-${customer.id}`}
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              disabled={isPending}
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>

          {message !== null && (
            <p role="alert" className="text-xs text-destructive">
              {message}
            </p>
          )}

          {state?.success === true && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("edit.success")}
            </p>
          )}

          <SheetFooter className="px-0">
            <Button type="button" variant="admin-outline" disabled={isPending} onClick={() => onOpenChange(false)}>
              {t("edit.cancel")}
            </Button>
            <Button variant="admin" type="submit" disabled={isPending} className="gap-1.5">
              {isPending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {isPending ? t("edit.saving") : t("edit.save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
