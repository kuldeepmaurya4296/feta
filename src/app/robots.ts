import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/courses", "/register", "/login", "/verify", "/contact", "/privacy", "/terms", "/refund-policy"],
        disallow: ["/admin", "/student"],
      },
    ],
  };
}
