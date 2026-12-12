import type { Metadata } from "next";

export const metadata: Metadata = { title: "Course Management Studio" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
