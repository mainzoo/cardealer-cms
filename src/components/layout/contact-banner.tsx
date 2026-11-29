import React, { Suspense } from "react";
import { MapPin, Phone, Clock, ExternalLink } from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiX,
  SiYoutube,
} from "@icons-pack/react-simple-icons";
import { getActiveLocations } from "@/lib/locations";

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
      className="min-h-[420px] border-t border-border bg-gradient-to-r from-card via-secondary/40 to-card"
    />
  );
}

async function ContactBannerContent() {
  const locations = await getActiveLocations();
  const mapLocation = locations[0];
  const mapAddress = mapLocation
    ? [
        mapLocation.address,
        `${mapLocation.city}, ${mapLocation.state} ${mapLocation.zipCode ?? ""}`.trim(),
        mapLocation.country,
      ].join(", ")
    : "";
  const mapQuery = encodeURIComponent(mapAddress);
  const mapEmbedUrl = `https://maps.google.com/maps?q=${mapQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  const mapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  return (
    <section className="relative overflow-hidden border-t border-border bg-gradient-to-r from-card via-secondary/40 to-card py-12 lg:py-16">
      <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="flex justify-center lg:col-span-5">
            <div className="w-full max-w-[320px] overflow-hidden rounded-[2.5rem] border-4 border-foreground/15 bg-card shadow-2xl lg:-my-6">
              <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  <span className="font-heading text-xs font-semibold uppercase tracking-wider">
                    Find Us
                  </span>
                </div>
                {mapLocation ? (
                  <a
                    href={mapsExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4 transition-opacity hover:opacity-90"
                    aria-label={`Open ${mapLocation.name} in Google Maps`}
                  >
                    <span>Maps</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              {mapLocation ? (
                <iframe
                  src={mapEmbedUrl}
                  className="h-[300px] w-full border-0 bg-muted sm:h-[340px]"
                  allowFullScreen={false}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title={`${mapLocation.name} map`}
                />
              ) : (
                <div className="flex h-[300px] items-center justify-center bg-muted p-6 text-center text-sm text-muted-foreground sm:h-[340px]">
                  No active locations are available right now.
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-6 text-foreground lg:col-span-7">
            <div className="space-y-2">
              <span className="font-heading text-xs font-bold uppercase tracking-widest text-primary">
                Visit Our Showrooms
              </span>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                Connect With Our Team Today
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Whether you are looking to test drive your dream car, appraise
                your trade-in, or discuss flexible financing options, our
                experts are ready to assist you.
              </p>
            </div>

            {locations.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                {locations.map((location) => (
                  <article
                    key={location.id}
                    className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 shadow-sm"
                  >
                    <h3 className="font-heading text-sm font-semibold uppercase tracking-wider">
                      {location.name}
                    </h3>

                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-primary/10 p-2 text-primary">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                          Location
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          {location.address}, {location.city}, {location.state}
                          {location.zipCode ? ` ${location.zipCode}` : ""},{" "}
                          {location.country}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-primary/10 p-2 text-primary">
                        <Phone className="h-5 w-5" />
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                          Phone Direct
                        </h4>
                        {location.phones.length > 0 ? (
                          <ul className="space-y-1.5">
                            {location.phones.map((phone) => {
                              const cleanPhone = phone.number.replace(/\D/g, "");
                              return (
                                <li key={`${location.id}-${cleanPhone}`}>
                                  <a
                                    href={`tel:${cleanPhone}`}
                                    className="block text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-primary hover:underline"
                                  >
                                    <span className="font-medium text-foreground">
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
                            No phone numbers available.
                          </p>
                        )}
                      </div>
                    </div>

                    {location.businessHours ? (
                      <div className="mt-auto flex items-start gap-3 border-t border-border pt-3">
                        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                        <div className="space-y-1">
                          <h4 className="font-heading text-xs font-semibold uppercase tracking-wider">
                            Business Hours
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
                No active locations are available right now.
              </p>
            )}

            <div className="flex items-center justify-center gap-3 border-t border-border pt-4 sm:justify-end">
              {socialLinks.map((social) => {
                const IconComp = social.icon;
                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit our ${social.name} page`}
                    className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition-colors hover:text-primary"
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
