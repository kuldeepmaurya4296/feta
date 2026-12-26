import "server-only";

/**
 * Cache-Control values (docs/backend/04-rest-api.md). `cdn-1m` is for public reads only: an admin edit
 * shows on the public site within about a minute, because revalidateTag doesn't empty the CDN.
 */
export type CachePolicy = "cdn-1m" | "private" | "none";

export const CACHE_CONTROL: Record<CachePolicy, string> = {
  "cdn-1m": "public, s-maxage=60, stale-while-revalidate=300",
  private: "private, no-store",
  none: "no-store",
};
