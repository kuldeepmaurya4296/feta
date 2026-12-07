import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { LMSProvider } from "@/context/LMSContext";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: {
    default: "FETA LMS | Fakhri eCommerce Training Academy",
    template: "%s | FETA LMS",
  },
  applicationName: "FETA LMS",
  description:
    "45-Day Career & Entrepreneurship Certification LMS by Fakhri IT Services — Student Management, Fees, Attendance, Courses, Video/PDF Lessons & Quiz-Gated Modules.",
  keywords: [
    "FETA",
    "Fakhri eCommerce Training Academy",
    "Fakhri IT Services",
    "eCommerce LMS",
    "45-Day Certification",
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
      "Build Your Career in eCommerce in 45 Days — Learn. Build. Launch. (30% Theory, 40% Practical, 30% Live Implementation).",
    type: "website",
    siteName: "FETA LMS",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-background text-foreground font-sans"
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <LMSProvider>
            {children}
            <Toaster position="top-right" richColors closeButton />
          </LMSProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
