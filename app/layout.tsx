import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Playfair_Display, Ultra } from "next/font/google";
import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SwRegister } from "@/components/sw-register";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const playfairDisplay = Playfair_Display({
  variable: "--font-dancing",
  subsets: ["latin"],
  weight: ["700"],
});

const ultra = Ultra({
  variable: "--font-ultra",
  subsets: ["latin"],
  weight: ["400"],
});

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "P1cks — 写真とデータ解析",
    template: "%s — P1cks",
  },
  description: "一期一会の瞬間を記録する写真ポートフォリオアプリ。",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "P1cks",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      appearance={{ layout: { applicationName: "P1cks" } }}
    >
      <html
        lang="ja"
        className={`${geistSans.variable} ${geistMono.variable} ${playfairDisplay.variable} ${ultra.variable} h-full antialiased`}
      >
        <body className="bg-[#0a0a0b] text-[#ece8e1]">
          <SwRegister />
          <Suspense fallback={null}><SiteHeader /></Suspense>
          <div className="main-layout flex min-h-screen flex-col md:pt-0 md:pb-0 md:ml-[72px]" style={{ paddingTop: "calc(44px + env(safe-area-inset-top))", paddingBottom: "calc(49px + env(safe-area-inset-bottom))" }}>
            <main className="flex-1">{children}</main>
            <Suspense fallback={null}><SiteFooter /></Suspense>
          </div>
        </body>
      </html>
    </ClerkProvider>
  );
}
