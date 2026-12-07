import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Register" };

// The register page reads ?program= from the URL, which needs a Suspense boundary.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
