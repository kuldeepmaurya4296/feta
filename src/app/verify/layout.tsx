import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Certificate",
  description: "Verify official FETA student certificates by certificate number or verification code.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
