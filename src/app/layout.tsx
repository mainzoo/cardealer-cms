import type { Metadata } from "next";
import "./globals.css";
import { Mulish, Roboto } from "next/font/google";
import { cn } from "@/lib/utils";
import NextTopLoader from "nextjs-toploader";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { getThemePreset } from "@/lib/theme-preset.server";

export const metadata: Metadata = {
  title: "Car Dealer CMS",
  description: "Car dealer CMS Application with IA",
};

const mulish = Mulish({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
  weight: "variable",
});

const roboto = Roboto({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  weight: "400",
});

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const themePreset = await getThemePreset();

  return (
    <html
      lang="en"
      data-theme-preset={themePreset}
      className="h-full"
      suppressHydrationWarning
    >
      <body
        className={cn(
          "min-h-full flex flex-col antialiased overscroll-none bg-background",
          roboto.variable,
          mulish.variable,
        )}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <NextTopLoader showSpinner={false} />
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
