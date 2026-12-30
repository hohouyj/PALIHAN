import type { Metadata, Viewport } from "next";
import "./globals.css";
import SiteNav from "@/components/SiteNav";
import PwaRegister from "@/components/PwaRegister";
import StorageBanner from "@/components/StorageBanner";

export const metadata: Metadata = {
  title: "Gubat Banwa — Compendium & Character Builder",
  description:
    "A browsable compendium and local character builder for Gubat Banwa, the Filipino martial-arts TTRPG of the Sword Isles.",
  applicationName: "Gubat Banwa",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Gubat Banwa", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#6B1414",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SiteNav />
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="no-print mx-auto max-w-6xl px-4 py-8 text-center text-xs text-ink/60">
          Fan-made reference tool. Gubat Banwa is © makapatag / Swordsfall.
          Character data is stored only in your browser.
          <PwaRegister />
          <StorageBanner />
        </footer>
      </body>
    </html>
  );
}
