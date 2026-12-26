/**
 * The site's public address. Production is https://learnatfeta.com. Set NEXT_PUBLIC_SITE_URL per environment
 * (http://localhost:3000 in development); when it is missing the production address is used.
 */
export const PRODUCTION_SITE_URL = "https://learnatfeta.com";

function clean(raw: string | undefined): string {
  try {
    const url = new URL(raw && raw.trim() ? raw.trim() : PRODUCTION_SITE_URL);
    return url.origin;
  } catch {
    return PRODUCTION_SITE_URL;
  }
}

/** e.g. "https://learnatfeta.com" (no trailing slash). */
export const SITE_URL = clean(process.env.NEXT_PUBLIC_SITE_URL);

/** e.g. "learnatfeta.com", for printed paper and message text. */
export const SITE_HOST = new URL(SITE_URL).host;
