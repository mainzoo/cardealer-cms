"use client";

import * as React from "react"
import { cn } from "cn"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react"

type PaginationTone = "default" | "admin"

function Pagination({
  className,
  tone = "default",
  "aria-label": ariaLabel,
  ...props
}: React.ComponentProps<"nav"> & { tone?: PaginationTone }) {
  const t = useTranslations("Pagination")

  return (
    <nav
      role="navigation"
      aria-label={ariaLabel ?? t("label")}
      data-slot="pagination"
      data-tone={tone}
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  )
}

function PaginationContent({
  className,
  ...props
}: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  )
}

function PaginationItem({ ...props }: React.ComponentProps<"li">) {
  return <li data-slot="pagination-item" {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
  tone?: PaginationTone
} & Pick<React.ComponentProps<typeof Button>, "size"> &
  React.ComponentProps<"a">

function PaginationLink({
  className,
  isActive,
  tone = "default",
  size = "icon",
  ...props
}: PaginationLinkProps) {
  const adminVariant = isActive ? "admin-selected" : "admin-ghost"
  const publicVariant = isActive ? "outline" : "ghost"

  return (
    <Button
      variant={tone === "admin" ? adminVariant : publicVariant}
      size={size}
      className={cn(
        tone === "admin"
          ? !isActive && "text-muted-foreground"
          : isActive
            ? "border-brand-primary bg-brand-primary text-brand-dark font-semibold shadow-xs hover:bg-brand-primary-light hover:text-brand-dark dark:border-brand-primary dark:bg-brand-primary dark:text-brand-dark dark:hover:bg-brand-primary-light dark:hover:text-brand-dark"
            : "text-inventory-foreground hover:bg-brand-primary-lighter/50 hover:text-brand-primary-dark dark:hover:bg-brand-primary-dark/25 dark:hover:text-brand-primary",
        className
      )}
      nativeButton={false}
      render={
        <a
          aria-current={isActive ? "page" : undefined}
          data-slot="pagination-link"
          data-active={isActive}
          {...props}
        />
      }
    />
  )
}

function PaginationPrevious({
  className,
  text,
  ...props
}: React.ComponentProps<typeof PaginationLink> & { text?: string }) {
  const t = useTranslations("Pagination");

  return (
    <PaginationLink
      aria-label={t("goToPreviousPage")}
      size="default"
      className={cn("pl-1.5!", className)}
      {...props}
    >
      <ChevronLeftIcon data-icon="inline-start" />
      <span className="hidden sm:block">{text ?? t("previous")}</span>
    </PaginationLink>
  )
}

function PaginationNext({
  className,
  text,
  ...props
}: React.ComponentProps<typeof PaginationLink> & { text?: string }) {
  const t = useTranslations("Pagination");

  return (
    <PaginationLink
      aria-label={t("goToNextPage")}
      size="default"
      className={cn("pr-1.5!", className)}
      {...props}
    >
      <span className="hidden sm:block">{text ?? t("next")}</span>
      <ChevronRightIcon data-icon="inline-end" />
    </PaginationLink>
  )
}

function PaginationEllipsis({
  className,
  tone = "default",
  ...props
}: React.ComponentProps<"span"> & { tone?: PaginationTone }) {
  const t = useTranslations("Pagination");

  return (
    <span
      aria-hidden
      data-slot="pagination-ellipsis"
      data-tone={tone}
      className={cn(
        "flex size-8 items-center justify-center text-muted-foreground [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <MoreHorizontalIcon
      />
      <span className="sr-only">{t("morePages")}</span>
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
