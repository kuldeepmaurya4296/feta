import type { MetadataRoute } from "next";
import { initialCourses } from "@/data";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://feta-lms.vercel.app";
  return [
    { url: `${base}/`, priority: 1.0 },
    { url: `${base}/courses`, priority: 0.9 },
    // Seeded program pages (courses added in Course Studio live only in the browser).
    ...initialCourses
      .filter((c) => c.published !== false)
      .map((c) => ({ url: `${base}/courses/${c._id}`, priority: 0.8 })),
    { url: `${base}/register`, priority: 0.9 },
    { url: `${base}/login`, priority: 0.7 },
  ];
}
