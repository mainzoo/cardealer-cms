"use client";

import React, { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import {
  ArrowRight,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClassifiedCard } from "@/components/inventory/classified-card";
import type { Favourites } from "@/config/types";
import { routes } from "@/config/routes";
import { aiSmartSearchAction } from "@/app/actions/smart-search.action";
import type { SmartSearchState } from "@/app/actions/smart-search.action";
import { BODY_TYPES, TRANSMISSIONS } from "@/config/classified-enums";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { routing } from "@/i18n/routing";
import { translateVehicleValue } from "@/lib/vehicle-value-label";

import type { ActiveLocation } from "@/config/types";

interface Taxonomies {
  makes: { id: number; name: string }[];
  models: { id: number; name: string; makeId: number }[];
  ranges: { minPrice: number; maxPrice: number };
}

interface Props {
  taxonomies: Taxonomies;
  initialData: SmartSearchState;
  favourites: Favourites | null;
  locations?: ActiveLocation[];
}


const PRICE_STEPS = [10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000];

export function SmartSearchSection({ taxonomies, initialData, favourites, locations = [] }: Props) {
  const t = useTranslations("SmartSearch");
  const currentLocale = useLocale();
  const locale = hasLocale(routing.locales, currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const tFilters = useTranslations("Filters");
  const tCommon = useTranslations("Common");
  const tValues = useTranslations("VehicleValues");
  const [prompt, setPrompt] = useState("");
  const [isPending, startTransition] = useTransition();
  const [data, setData] = useState<SmartSearchState>(initialData);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedLocationSlug, setSelectedLocationSlug] = useState<string>("all");

  const [make, setMake] = useState<string>(data.filters.make || "");
  const [model, setModel] = useState<string>(data.filters.model || "");
  const [bodyType, setBodyType] = useState<
    NonNullable<SmartSearchState["filters"]["bodyType"]> | ""
  >(data.filters.bodyType || "");
  const [maxPrice, setMaxPrice] = useState<string>(data.filters.maxPrice ? String(data.filters.maxPrice) : "");
  const [transmission, setTransmission] = useState<
    NonNullable<SmartSearchState["filters"]["transmission"]> | ""
  >(data.filters.transmission || "");

  const updateFromResult = (result: SmartSearchState) => {
    setData(result);
    setMake(result.filters.make ?? "");
    setModel(result.filters.model ?? "");
    setBodyType(result.filters.bodyType ?? "");
    setMaxPrice(
      result.filters.maxPrice == null ? "" : String(result.filters.maxPrice),
    );
    setTransmission(result.filters.transmission ?? "");
  };

  const runSearch = (
    searchPrompt: string,
    manualFilters: Parameters<typeof aiSmartSearchAction>[1],
    locSlug: string = selectedLocationSlug,
  ) => {
    startTransition(async () => {
      try {
        const result = await aiSmartSearchAction(searchPrompt, {
          ...manualFilters,
          locationSlug: locSlug,
        }, locale);
        updateFromResult(result);
      } catch {
        toast.error(t("searchFailed"));
      }
    });
  };

  const handleLocationChange = (locSlug: string) => {
    setSelectedLocationSlug(locSlug);
    runSearch(prompt, {
      make: make || null,
      model: model || null,
      bodyType: bodyType || null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      transmission: transmission || null,
    }, locSlug);
  };

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runSearch(prompt, {
      make: make || null,
      model: model || null,
      bodyType: bodyType || null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      transmission: transmission || null,
    });
  };

  const handleReset = () => {
    setPrompt("");
    setMake("");
    setModel("");
    setBodyType("");
    setMaxPrice("");
    setTransmission("");
    setSelectedLocationSlug("all");
    runSearch("", {}, "all");
  };

  const selectedMakeObj = taxonomies.makes.find((m) => m.name === make);
  const availableModels = selectedMakeObj ? taxonomies.models.filter((m) => m.makeId === selectedMakeObj.id) : [];
  const priceSteps = Array.from(
    new Set([
      taxonomies.ranges.minPrice,
      ...PRICE_STEPS.filter(
        (price) =>
          price >= taxonomies.ranges.minPrice &&
          price <= taxonomies.ranges.maxPrice,
      ),
      taxonomies.ranges.maxPrice,
      ...(maxPrice ? [Number(maxPrice)] : []),
    ]),
  ).sort((a, b) => a - b);

  const inventoryParams = new URLSearchParams();
  if (data.filters.q) inventoryParams.set("q", data.filters.q);
  if (data.filters.make) inventoryParams.set("make", data.filters.make);
  if (data.filters.model) inventoryParams.set("model", data.filters.model);
  if (data.filters.bodyType) inventoryParams.set("bodyType", data.filters.bodyType);
  if (data.filters.transmission) inventoryParams.set("transmission", data.filters.transmission);
  if (data.filters.maxPrice) inventoryParams.set("maxPrice", String(data.filters.maxPrice));
  if (selectedLocationSlug && selectedLocationSlug !== "all") {
    inventoryParams.set("location", selectedLocationSlug);
  }

  const inventoryHref = `${routes.inventory}${inventoryParams.toString() ? `?${inventoryParams.toString()}` : ""}`;

  const selectedLocationObj = locations.find((l) => l.slug === selectedLocationSlug);

  return (
    <section className="flex flex-col gap-8 rounded-3xl border border-smart-search-border bg-smart-search text-smart-search-foreground shadow-xl p-6 md:p-10">
      <div className="flex flex-col items-center text-center gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand-secondary-dark/30 bg-brand-secondary-lighter/50 px-4 py-1.5 text-xs font-semibold text-brand-secondary-dark dark:border-brand-secondary/40 dark:bg-brand-secondary/15 dark:text-brand-secondary">
          <Sparkles className="h-3.5 w-3.5 animate-pulse" />
          <span>{t("tagline")}</span>
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h2>
        <p className="text-sm text-muted-foreground max-w-2xl">
          {t("subtitle")}
        </p>
      </div>

      <form onSubmit={handleSearch} aria-busy={isPending} className="flex flex-col gap-4">
        <div className="relative flex items-center shadow-md rounded-2xl overflow-hidden border border-smart-search-border bg-background focus-within:border-brand-primary-dark focus-within:ring-2 focus-within:ring-brand-primary/35 dark:focus-within:border-brand-primary">
          <Search className="absolute left-4 h-5 w-5 text-muted-foreground" />
          <Input
            className="w-full pl-12 pr-32 py-6 text-base border-0 focus-visible:ring-0 bg-transparent dark:bg-transparent text-smart-search-foreground placeholder:text-muted-foreground"
            aria-label={t("inputAriaLabel")}
            placeholder={t("inputPlaceholder")}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="absolute right-2 flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdvanced(!showAdvanced)} className="hidden sm:inline-flex text-xs gap-1 border border-smart-search-border hover:bg-smart-search-hover dark:hover:bg-smart-search-hover">
              <SlidersHorizontal className="h-3.5 w-3.5" /> {showAdvanced ? t("hideFilters") : t("filters")}
            </Button>
            <Button type="submit" disabled={isPending} className="gap-1.5 bg-brand-primary text-brand-dark font-semibold hover:bg-brand-primary-light shadow-sm">
              {isPending ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {isPending ? t("analyzing") : t("searchButton")}
            </Button>
          </div>
        </div>

        {showAdvanced && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{tFilters("make")}</label>
            <Select value={make} onValueChange={(v) => { setMake(v === "all-makes" ? "" : v || ""); setModel(""); }}>
              <SelectTrigger aria-label={tFilters("make")} className="w-full bg-background"><SelectValue placeholder={tFilters("allMakes")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-makes">{tFilters("allMakes")}</SelectItem>
                {taxonomies.makes.map((m) => (<SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{tFilters("model")}</label>
            <Select disabled={!make} value={model} onValueChange={(v) => setModel(v === "all-models" ? "" : v || "")}>
              <SelectTrigger aria-label={tFilters("model")} className="w-full bg-background"><SelectValue placeholder={tFilters("allModels")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-models">{tFilters("allModels")}</SelectItem>
                {availableModels.map((m) => (<SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{tFilters("bodyType")}</label>
            <Select
              value={bodyType}
              onValueChange={(value) =>
                setBodyType(BODY_TYPES.find((type) => type === value) ?? "")
              }
            >
              <SelectTrigger aria-label={tFilters("bodyType")} className="w-full bg-background"><SelectValue placeholder={tFilters("allBodyTypes")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-body-types">{tFilters("allBodyTypes")}</SelectItem>
                {BODY_TYPES.map((b) => (<SelectItem key={b} value={b}>{translateVehicleValue(b, tValues)}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{tFilters("transmission")}</label>
            <Select
              value={transmission}
              onValueChange={(value) =>
                setTransmission(
                  TRANSMISSIONS.find((item) => item === value) ?? "",
                )
              }
            >
              <SelectTrigger aria-label={tFilters("transmission")} className="w-full bg-background"><SelectValue placeholder={tFilters("allTransmissions")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-transmissions">{tFilters("allTransmissions")}</SelectItem>
                {TRANSMISSIONS.map((value) => (
                  <SelectItem key={value} value={value}>{translateVehicleValue(value, tValues)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">{tFilters("maxPrice")}</label>
            <Select value={maxPrice} onValueChange={(v) => setMaxPrice(v === "no-limit" ? "" : v || "")}>
              <SelectTrigger aria-label={tFilters("maxPrice")} className="w-full bg-background"><SelectValue placeholder={tFilters("noLimit")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="no-limit">{tFilters("noLimit")}</SelectItem>
                {priceSteps.map((p) => (<SelectItem key={p} value={String(p)}>${p.toLocaleString()}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
        </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => runSearch(prompt, {
              make: make || null,
              model: model || null,
              bodyType: bodyType || null,
              maxPrice: maxPrice ? Number(maxPrice) : null,
              transmission: transmission || null,
            })} disabled={isPending} className="text-xs border-smart-search-border dark:border-smart-search-border hover:bg-smart-search-hover dark:hover:bg-smart-search-hover">
              <RefreshCw className={`h-3 w-3 mr-1.5 ${isPending ? "animate-spin" : ""}`} />               {t("updateSearch")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleReset} disabled={isPending} className="text-xs text-muted-foreground hover:bg-smart-search-hover dark:hover:bg-smart-search-hover">{tCommon("clearAll")}</Button>
          </div>
          <span aria-live="polite" className="text-xs font-medium text-muted-foreground">
            {isPending ? t("updatingResults") : t("resultsFoundCount", { count: data.total })}
          </span>
        </div>
      </form>

      {data.reasoning && (
        <div className="flex items-start gap-3 rounded-2xl border border-brand-primary-dark/30 bg-brand-primary-lighter/35 p-4 text-sm text-smart-search-foreground dark:border-brand-primary/35 dark:bg-brand-primary/10">
          <Sparkles className="h-5 w-5 text-brand-secondary-dark dark:text-brand-secondary shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold">{t("aiInsight")}</span>
            <p className="text-smart-search-foreground/80 text-xs leading-relaxed">{data.reasoning}</p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <h3 className="text-lg font-bold tracking-tight">{t("recommendedVehicles")}</h3>
              <Link href={inventoryHref} className="text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1 sm:hidden">
                {t("viewAllCount", { count: data.total })} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            {locations.length > 0 && (
              <>
                <div className="w-full sm:hidden">
                  <Select value={selectedLocationSlug} onValueChange={(val) => handleLocationChange(val ?? "all")}>
                    <SelectTrigger aria-label={t("locationAriaLabel")} className="w-full bg-background">
                      <MapPin className="h-4 w-4 text-primary shrink-0 mr-2" />
                      <SelectValue placeholder={tCommon("allLocations")}>
                        {selectedLocationSlug === "all" ? tCommon("allLocations") : selectedLocationObj?.name || tCommon("allLocations")}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{tCommon("allLocations")}</SelectItem>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.slug}>
                          {loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div
                  role="group"
                  aria-label={t("locationAriaLabel")}
                  className="hidden sm:inline-flex items-center gap-1 border border-smart-search-border bg-smart-search-hover/40 p-1 rounded-xl whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleLocationChange("all")}
                    aria-pressed={selectedLocationSlug === "all"}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      selectedLocationSlug === "all"
                        ? "bg-brand-primary text-brand-dark shadow-sm"
                        : "text-smart-search-foreground/75 hover:bg-smart-search-hover hover:text-smart-search-foreground"
                    }`}
                  >
                    {tCommon("allLocations")}
                  </button>
                  {locations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleLocationChange(loc.slug)}
                      aria-pressed={selectedLocationSlug === loc.slug}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        selectedLocationSlug === loc.slug
                          ? "bg-brand-primary text-brand-dark shadow-sm"
                          : "text-smart-search-foreground/75 hover:bg-smart-search-hover hover:text-smart-search-foreground"
                      }`}
                    >
                      {loc.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <Link href={inventoryHref} className="text-sm font-semibold text-primary hover:underline hidden sm:inline-flex items-center gap-1">
            {t("viewAllCount", { count: data.total })} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {data.classifieds.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 rounded-2xl border border-dashed border-smart-search-border text-center gap-3">
            <p className="text-sm font-medium text-muted-foreground">{t("noVehicles")}</p>
            <Button variant="outline" size="sm" onClick={handleReset} className="border-smart-search-border dark:border-smart-search-border hover:bg-smart-search-hover dark:hover:bg-smart-search-hover">{t("resetSearch")}</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.classifieds.map((classified) => (
              <ClassifiedCard
                key={classified.id}
                classified={classified}
                favourites={favourites}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-center pt-2 border-t border-smart-search-border">
        <Button size="lg" className="w-full sm:w-auto font-semibold gap-2 shadow-sm bg-brand-primary text-brand-dark hover:bg-brand-primary-light" render={<Link href={inventoryHref} />}>
          {t("viewAllInventoryCount", { count: data.total })} <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}
