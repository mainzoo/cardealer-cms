import React, { Suspense } from "react";
import { MapPin, Phone, Clock } from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiX,
  SiYoutube,
} from "@icons-pack/react-simple-icons";
import { getActiveLocations } from "@/lib/locations";
import { LocationMapPhone } from "@/components/layout/location-map-phone";
import { getTranslations } from "next-intl/server";

const socialLinks = [
  { name: "Facebook", href: "https://facebook.com", icon: SiFacebook },
  { name: "Instagram", href: "https://instagram.com", icon: SiInstagram },
  { name: "X", href: "https://x.com", icon: SiX },
  { name: "YouTube", href: "https://youtube.com", icon: SiYoutube },
] as const;

function ContactBannerFallback() {
  return (
    <div
      aria-hidden="true"
      className="min-h-[420px] border-t border-contact-border bg-contact bg-linear-to-r from-contact via-brand-primary-lighter/35 to-contact dark:via-brand-primary-dark/25"
    />
  );
}

async function ContactBannerContent() {
  const [locations, t] = await Promise.all([
    getActiveLocations(),
    getTranslations("Contact"),
  ]);

  return (
    <section className="relative overflow-hidden border-y border-contact-border bg-contact bg-linear-to-r from-contact via-brand-primary-lighter/35 to-contact dark:from-contact dark:via-brand-primary-dark/25 dark:to-contact text-contact-foreground py-12 lg:py-16">
      <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="flex justify-center lg:col-span-5">
            <LocationMapPhone locations={locations} />
          </div>

          <div className="flex flex-col gap-6 text-contact-foreground lg:col-span-7">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-brand-secondary-dark/30 bg-brand-secondary-lighter/60 px-3 py-1 font-heading text-xs font-bold uppercase tracking-widest text-brand-secondary-dark dark:border-brand-secondary/40 dark:bg-brand-secondary/15 dark:text-brand-secondary">
                {t("badge")}
              </span>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                {t("bannerTitle")}
              </h2>
              <p className="text-sm text-contact-foreground/80 sm:text-base">
                {t("bannerSubtitle")}
              </p>
            </div>

            {locations.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                {locations.map((location) => (
                  <article
                    key={location.id}
                    className="flex flex-col gap-4 rounded-2xl border border-brand-primary-dark/25 bg-brand-light/90 p-4 text-brand-dark shadow-sm transition-all duration-200 hover:border-brand-primary-dark hover:shadow-md dark:border-brand-primary/30 dark:bg-brand-dark-soft/85 dark:text-brand-light dark:hover:border-brand-primary"
                  >
                    <h3 className="font-heading text-sm font-semibold uppercase tracking-wider">
                      {location.name}
                    </h3>

                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-brand-primary-lighter/50 p-2 text-brand-primary-dark dark:bg-brand-primary-dark/25 dark:text-brand-primary">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                          {t("locationLabel")}
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          {location.address}, {location.city}, {location.state}
                          {location.zipCode ? ` ${location.zipCode}` : ""},{" "}
                          {location.country}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-brand-primary-lighter/50 p-2 text-brand-primary-dark dark:bg-brand-primary-dark/25 dark:text-brand-primary">
                        <Phone className="h-5 w-5" />
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                          {t("phoneLabel")}
                        </h4>
                        {location.phones.length > 0 ? (
                          <ul className="space-y-1.5">
                            {location.phones.map((phone) => {
                              const cleanPhone = phone.number.replace(/\D/g, "");
                              return (
                                <li key={`${location.id}-${cleanPhone}`}>
                                  <a
                                    href={`tel:${cleanPhone}`}
                                    className="block text-xs text-brand-dark underline-offset-2 transition-colors hover:text-brand-primary-dark hover:underline dark:text-brand-light dark:hover:text-brand-primary"
                                  >
                                    <span className="font-medium">
                                      {phone.label}:
                                    </span>{" "}
                                    {phone.number}
                                  </a>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {t("noPhones")}
                          </p>
                        )}
                      </div>
                    </div>

                    {location.businessHours ? (
                      <div className="mt-auto flex items-start gap-3 border-t border-border pt-3">
                        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary-dark dark:text-brand-primary" />
                        <div className="space-y-1">
                          <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                            {t("businessHours")}
                          </h4>
                          <p className="text-xs font-medium text-muted-foreground">
                            {location.businessHours}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">
                {t("noLocations")}
              </p>
            )}

            <div className="flex items-center justify-center gap-3 border-t border-contact-border pt-4 sm:justify-end">
              {socialLinks.map((social) => {
                const IconComp = social.icon;
                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("socialLinkLabel", { name: social.name })}
                    className="rounded-lg border border-brand-primary-dark/25 bg-brand-light/90 p-2 text-brand-dark transition-colors hover:border-brand-secondary hover:text-brand-secondary-dark dark:border-brand-primary/30 dark:bg-brand-dark-soft dark:text-brand-light dark:hover:border-brand-secondary dark:hover:text-brand-secondary"
                  >
                    <IconComp className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ContactBanner() {
  return (
    <Suspense fallback={<ContactBannerFallback />}>
      <ContactBannerContent />
    </Suspense>
  );
}
