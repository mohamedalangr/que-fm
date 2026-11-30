import type { Metadata, Viewport } from "next";
import {
  IBM_Plex_Sans_Arabic,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { BottomNavBar } from "@/components/BottomNavBar";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
});

const ibmArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

export const viewport: Viewport = {
  themeColor: "#FF5A36",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Que.fm — Ask. Voice. Repeat. Anonymously.",
  description:
    "Ask anything anonymously or openly. Reply with text, photos, or a 15-second voice note.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/voxa-mark.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Que.fm",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${spaceGrotesk.variable} ${ibmArabic.variable}`}
    >
      <body className="font-sans antialiased bg-cream text-ink selection:bg-flame selection:text-white pb-[calc(6rem+env(safe-area-inset-bottom))] overflow-x-clip">
        <Navbar />
        <main className="mx-auto w-full max-w-4xl px-3.5 sm:px-4 py-5 sm:py-6">
          {children}
        </main>
        <BottomNavBar />
      </body>
    </html>
  );
}
