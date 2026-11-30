import type { Metadata, Viewport } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { InstallBanner } from "@/components/InstallBanner";
import { PwaRegister } from "@/components/PwaRegister";
import { safeAuth } from "@/lib/safe-auth";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
});

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "BBGK Bookings — Boggomsbaai Golf Club",
  description: "Book fourball tee times at Boggomsbaai Golf Club",
  applicationName: "BBGK Bookings",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BBGK",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a3d2e",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await safeAuth();
  const signedIn = Boolean(session?.user);

  return (
    <html lang="en-ZA">
      <body
        className={`${display.variable} ${sans.variable} min-h-screen antialiased has-mobile-nav`}
      >
        <PwaRegister />
        <SiteHeader />
        <InstallBanner />
        <main className="app-main mx-auto max-w-5xl px-4 py-6 sm:py-8">
          {children}
        </main>
        <footer className="app-footer mx-auto max-w-5xl px-4 pb-6 text-xs text-emerald-950/50">
          Contact details are used only for club administration. This notice is
          informational and does not claim POPIA legal compliance.{" "}
          <a href="/share" className="underline">
            Share app
          </a>
        </footer>
        <MobileBottomNav signedIn={signedIn} />
      </body>
    </html>
  );
}
