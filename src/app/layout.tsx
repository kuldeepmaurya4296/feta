import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { ApiDataSync } from "@/components/shared/ApiDataSync";
import { PublicSmoothScroll } from "@/components/layout/PublicSmoothScroll";
import { LMSProvider } from "@/context/LMSContext";
import { PageTransition } from "@/components/shared/PageTransition";
import { Toaster } from "sonner";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE_URL } from "@/lib/site";

// globals.css already uses these variables; they were never defined, so text fell back to system-ui.
const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  // Makes Open Graph images and canonical links absolute: https://learnatfeta.com in production.
  metadataBase: new URL(SITE_URL),
  title: {
    default: "FETA LMS | Fakhri eCommerce Training Academy",
    template: "%s | FETA LMS",
  },
  applicationName: "FETA LMS",
  description:
    "Official FETA 30-Day Launchpad, 60-Day Amazon Professional & 90-Day Digital Commerce & Business Entrepreneurship Expert LMS by Fakhri IT Services.",
  keywords: [
    "FETA",
    "Fakhri eCommerce Training Academy",
    "Fakhri IT Services",
    "eCommerce LMS",
    "Amazon Business Launchpad",
    "Amazon Professional",
    "Digital Commerce Expert",
    "Bhopal",
  ],
  authors: [{ name: "Fakhri IT Services" }],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "FETA LMS | Fakhri eCommerce Training Academy",
    description:
      "Official FETA 30-Day Launchpad, 60-Day Amazon Professional & 90-Day Digital Commerce & Business Entrepreneurship Expert LMS.",
    type: "website",
    siteName: "FETA LMS",
    locale: "en_IN",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-background text-foreground font-sans"
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <LMSProvider>
            <ApiDataSync />
            <Suspense fallback={null}>
              <PublicSmoothScroll />
            </Suspense>
            <PageTransition>{children}</PageTransition>
            <Toaster position="top-right" richColors closeButton />
          </LMSProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
