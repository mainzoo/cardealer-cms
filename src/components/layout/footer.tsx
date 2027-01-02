import React from "react";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";
import { navLinks } from "@/config/constants";
import { NewsletterForm } from "@/components/layout/newsletter-form";
import { getTranslations } from "next-intl/server";
import {
  SiFacebook,
  SiInstagram,
  SiX,
  SiYoutube,
} from "@icons-pack/react-simple-icons";

const socialLinks = [
  { name: "Facebook", href: "https://facebook.com", icon: SiFacebook },
  { name: "Instagram", href: "https://instagram.com", icon: SiInstagram },
  { name: "X", href: "https://x.com", icon: SiX },
  { name: "YouTube", href: "https://youtube.com", icon: SiYoutube },
] as const;

export async function PublicFooter() {
  const [tFooter, tNav] = await Promise.all([
    getTranslations("Footer"),
    getTranslations("Navigation"),
  ]);
  const currentYear = 2026;

  return (
    <footer className="relative border-t border-brand-primary/40 bg-footer text-footer-foreground">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-linear-to-r from-brand-primary via-brand-secondary to-brand-primary"
      />
      <div className="mx-auto w-full max-w-screen-2xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Top 3-column grid */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {/* Column 1: Brand & Socials */}
          <div className="flex flex-col gap-4">
            <Link
              href={routes.home}
              className="text-xl font-bold tracking-tight text-footer-foreground transition-colors hover:text-brand-primary"
            >
              CarDealer CMS
            </Link>
            <p className="text-sm text-footer-foreground/75">
              {tFooter("description")}
            </p>
            <div className="flex items-center gap-4">
              {socialLinks.map((social) => {
                const IconComponent = social.icon;
                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={tFooter("socialLinkLabel", { name: social.name })}
                    className="rounded-lg border border-footer-foreground/15 bg-footer-foreground/5 p-2 text-footer-foreground/80 transition-colors hover:border-brand-secondary hover:bg-brand-secondary/15 hover:text-brand-secondary"
                  >
                    <IconComponent className="h-5 w-5" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Column 2: Quick Navigation */}
          <div className="flex flex-col gap-4">
            <h3 className="font-heading text-base font-semibold uppercase tracking-wide text-footer-foreground">
              {tFooter("quickLinks")}
            </h3>
            <ul className="flex flex-col gap-2.5">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-footer-foreground/75 transition-colors hover:text-brand-primary"
                  >
                    {tNav(link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Newsletter Form */}
          <div className="flex flex-col gap-4">
            <h3 className="font-heading text-base font-semibold uppercase tracking-wide text-footer-foreground">
              {tFooter("stayUpdated")}
            </h3>
            <p className="text-sm text-footer-foreground/75">
              {tFooter("newsletterDesc")}
            </p>
            <NewsletterForm />
          </div>
        </div>

        {/* Bottom Legal & Corporate Info */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-footer-foreground/15 pt-6 text-center text-sm text-footer-foreground/70 sm:flex-row">
          <p>&copy; {currentYear} CarDealer CMS. {tFooter("rights")}</p>
          <p className="text-xs">
            {tFooter("license")}
          </p>
        </div>
      </div>
    </footer>
  );
}
