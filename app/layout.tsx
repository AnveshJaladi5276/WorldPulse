import type { Metadata, Viewport } from "next";
import { Archivo, Inter, JetBrains_Mono } from "next/font/google";
import { THEME_BOOT_SCRIPT } from "@/lib/theme/theme";
import "./globals.css";

// Self-hosted at build time by next/font (no requests to Google from the browser).
const archivo = Archivo({ subsets: ["latin"], weight: ["700", "800", "900"], variable: "--font-archivo" });
const inter = Inter({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono-label" });

export const metadata: Metadata = {
  title: "WORLD PULSE",
  description: "The World, In Every Pulse.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme is set before first paint by the boot script, so React must not complain about it.
    <html lang="en" data-theme="auto" suppressHydrationWarning className={`${archivo.variable} ${inter.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
