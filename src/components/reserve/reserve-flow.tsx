"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createReservationAction } from "@/app/actions/customer.action";
import {
  reserveFormSchema,
  type ReservationActionState,
  type ReserveFormInput,
} from "@/app/schemas/form.schema";
import { routes } from "@/config/routes";
import { resolveReserveStep, type ReserveStep } from "./form-header";

interface ReserveClassified {
  slug: string;
  title: string;
  price: number;
}

interface ReserveFlowProps {
  classified: ReserveClassified;
}

const initialState: ReservationActionState = {
  success: false,
  message: "",
};

export function ReserveFlow({ classified }: ReserveFlowProps) {
  const t = useTranslations("Reserve");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const step: ReserveStep = resolveReserveStep(searchParams.get("step"));

  const [isNextPending, startNextTransition] = useTransition();
  const [isPrevPending, startPrevTransition] = useTransition();
  const [isSubmitting, startSubmitTransition] = useTransition();
  const [state, formAction, isActionPending] = useActionState(
    createReservationAction,
    initialState,
  );

  const successPath = routes.reserveSuccess(classified.slug);
  const lastHandledSuccessState = useRef<ReservationActionState | null>(null);
  const isSuccess =
    state.message === "SUCCESS" || state.message === "RESCHEDULED";

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    reset,
    formState: { errors },
  } = useForm<ReserveFormInput>({
    resolver: zodResolver(reserveFormSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      bookingDate: "",
    },
    mode: "onTouched",
  });

  const isBusy =
    isNextPending || isPrevPending || isSubmitting || isActionPending;

  const translateCode = (code?: string | null) =>
    code ? t(`errors.${code}`) : null;

  const goToStep = (next: ReserveStep, direction: "forward" | "back") => {
    const transition =
      direction === "back" ? startPrevTransition : startNextTransition;
    transition(() => {
      router.replace(`${pathname}?step=${next}`, { scroll: false });
    });
  };

  const handleNext = async () => {
    if (step === "welcome") {
      goToStep("date", "forward");
      return;
    }

    if (step === "date") {
      const isValid = await trigger("bookingDate");
      if (isValid) {
        goToStep("details", "forward");
      }
    }
  };

  const onSubmit = (values: ReserveFormInput) => {
    if (!termsAccepted) {
      setTermsError("TERMS_REQUIRED");
      return;
    }

    setTermsError(null);

    const formData = new FormData();
    formData.set("slug", classified.slug);
    formData.set("firstName", values.firstName);
    formData.set("lastName", values.lastName);
    formData.set("email", values.email);
    formData.set("phone", values.phone ?? "");
    formData.set("bookingDate", values.bookingDate);
    formData.set("terms", "true");

    startSubmitTransition(() => {
      formAction(formData);
    });
  };

  useEffect(() => {
    if (!isSuccess) {
      lastHandledSuccessState.current = null;
      return;
    }

    if (lastHandledSuccessState.current === state) return;

    lastHandledSuccessState.current = state;
    reset();
    setTermsAccepted(false);
    setTermsError(null);

    const onSuccessRoute =
      pathname === successPath ||
      (typeof window !== "undefined" &&
        window.location.pathname.endsWith(successPath));

    if (!onSuccessRoute) {
      router.push(successPath);
    }
  }, [isSuccess, pathname, reset, router, state, successPath]);

  const errorMessage = !isSuccess ? translateCode(state.message) : null;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      aria-busy={isBusy}
      className="flex flex-col gap-6 rounded-2xl border border-inventory-border bg-inventory p-6 text-inventory-foreground shadow-sm md:p-8"
    >
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm font-medium text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {step === "welcome" && (
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-extrabold tracking-tight">
            {t("welcome.title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("welcome.description")}
          </p>
          <div className="flex flex-col gap-1 rounded-xl border border-inventory-border bg-brand-light-muted/60 p-4 dark:bg-brand-dark-soft/80">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("welcome.vehicle")}
            </span>
            <span className="font-semibold">{classified.title}</span>
            <span className="mt-1 text-sm text-muted-foreground">
              {t("welcome.price")}:{" "}
              <span className="inline-flex items-center rounded-lg bg-brand-primary px-2 py-0.5 text-sm font-bold text-brand-dark">
                {format.number(classified.price, {
                  style: "currency",
                  currency: "USD",
                })}
              </span>
            </span>
          </div>
        </div>
      )}

      {step === "date" && (
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-extrabold tracking-tight">
            {t("date.title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("date.description")}
          </p>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="bookingDate"
              className="text-sm font-medium text-inventory-foreground/90"
            >
              {t("date.label")}
            </label>
            <div className="relative">
              <CalendarClock className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-brand-primary-dark dark:text-brand-primary" />
              <Input
                id="bookingDate"
                type="datetime-local"
                disabled={isBusy}
                aria-invalid={Boolean(errors.bookingDate)}
                className="border-inventory-border pl-9 focus-visible:border-brand-primary-dark focus-visible:ring-2 focus-visible:ring-brand-primary/35 dark:bg-transparent dark:focus-visible:border-brand-primary"
                {...register("bookingDate")}
              />
            </div>
            <p className="text-xs text-muted-foreground">{t("date.hint")}</p>
            {errors.bookingDate?.message && (
              <p className="text-xs text-destructive">
                {translateCode(errors.bookingDate.message)}
              </p>
            )}
          </div>
        </div>
      )}


      {step === "details" && (
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-extrabold tracking-tight">
            {t("details.title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("details.description")}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="firstName"
                className="text-sm font-medium text-inventory-foreground/90"
              >
                {t("details.firstName")}
              </label>
              <Input
                id="firstName"
                autoComplete="given-name"
                disabled={isBusy}
                aria-invalid={Boolean(errors.firstName)}
                className="border-inventory-border focus-visible:border-brand-primary-dark focus-visible:ring-2 focus-visible:ring-brand-primary/35 dark:bg-transparent dark:focus-visible:border-brand-primary"
                {...register("firstName")}
              />
              {errors.firstName?.message && (
                <p className="text-xs text-destructive">
                  {translateCode(errors.firstName.message)}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="lastName"
                className="text-sm font-medium text-inventory-foreground/90"
              >
                {t("details.lastName")}
              </label>
              <Input
                id="lastName"
                autoComplete="family-name"
                disabled={isBusy}
                aria-invalid={Boolean(errors.lastName)}
                className="border-inventory-border focus-visible:border-brand-primary-dark focus-visible:ring-2 focus-visible:ring-brand-primary/35 dark:bg-transparent dark:focus-visible:border-brand-primary"
                {...register("lastName")}
              />
              {errors.lastName?.message && (
                <p className="text-xs text-destructive">
                  {translateCode(errors.lastName.message)}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="email"
                className="text-sm font-medium text-inventory-foreground/90"
              >
                {t("details.email")}
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                disabled={isBusy}
                aria-invalid={Boolean(errors.email)}
                className="border-inventory-border focus-visible:border-brand-primary-dark focus-visible:ring-2 focus-visible:ring-brand-primary/35 dark:bg-transparent dark:focus-visible:border-brand-primary"
                {...register("email")}
              />
              {errors.email?.message && (
                <p className="text-xs text-destructive">
                  {translateCode(errors.email.message)}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="phone"
                className="text-sm font-medium text-inventory-foreground/90"
              >
                {t("details.phone")}
              </label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                disabled={isBusy}
                aria-invalid={Boolean(errors.phone)}
                className="border-inventory-border focus-visible:border-brand-primary-dark focus-visible:ring-2 focus-visible:ring-brand-primary/35 dark:bg-transparent dark:focus-visible:border-brand-primary"
                {...register("phone")}
              />
              {errors.phone?.message && (
                <p className="text-xs text-destructive">
                  {translateCode(errors.phone.message)}
                </p>
              )}
            </div>
          </div>

          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={termsAccepted}
              disabled={isBusy}
              onChange={(event) => {
                setTermsAccepted(event.target.checked);
                if (event.target.checked) setTermsError(null);
              }}
              className="mt-0.5 size-4 shrink-0 rounded border-input accent-brand-primary"
            />
            <span className="text-muted-foreground">{t("details.terms")}</span>
          </label>
          {termsError && (
            <p className="text-xs text-destructive">{translateCode(termsError)}</p>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-inventory-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        {step === "welcome" ? (
          <span />
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              goToStep(step === "details" ? "date" : "welcome", "back")
            }
            disabled={isBusy}
            className="gap-2 border-brand-primary-dark/50 bg-transparent text-brand-primary-dark hover:bg-brand-primary-lighter/40 dark:border-brand-primary/50 dark:bg-transparent dark:text-brand-primary dark:hover:bg-brand-primary/15"
          >
            {isPrevPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <ArrowLeft className="size-4" />
            )}
            {t("actions.back")}
          </Button>
        )}

        {step === "details" ? (
          <Button
            type="submit"
            disabled={isBusy}
            className={cn(
              "gap-2 bg-brand-primary font-semibold text-brand-dark shadow-md shadow-brand-primary/20 hover:bg-brand-primary-light",
              isBusy && "opacity-80",
            )}
          >
            {isSubmitting || isActionPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {isSubmitting || isActionPending
              ? t("actions.submitting")
              : t("actions.submit")}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleNext}
            disabled={isBusy}
            className="gap-2 bg-brand-primary font-semibold text-brand-dark shadow-md shadow-brand-primary/20 hover:bg-brand-primary-light"
          >
            {isNextPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : null}
            {t("actions.continue")}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>

      <p aria-live="polite" className="sr-only">
        {isSubmitting || isActionPending
          ? t("status.submitting")
          : isNextPending || isPrevPending
            ? t("status.navigating")
            : ""}
      </p>
    </form>
  );
}

