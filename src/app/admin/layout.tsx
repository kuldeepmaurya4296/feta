import type { Metadata } from "next";
import { AppShell } from "@/components/layout/AppShell";

// A section title resets the root template, so re-declare it for nested pages.
export const metadata: Metadata = { title: { default: "Admin dashboard", template: "%s | FETA LMS" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell portal="admin">{children}</AppShell>;
}
