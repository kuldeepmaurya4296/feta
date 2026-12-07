import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Batches", template: "%s | FETA LMS" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
