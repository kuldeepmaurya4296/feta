/**
 * Response headers for every page and API route (06-auth-security.md, 11-vapt.md §3), used by next.config.ts.
 *
 * The CSP has no nonces: nonces need every page rendered per request, which Partial Prerendering
 * (`cacheComponents`) can't do, so scripts allow 'unsafe-inline' as the Next.js guide says for that case.
 * XSS is kept out by React's escaping and the server's HTML sanitiser; the CSP still blocks other sites'
 * scripts, plugins, `<base>` tricks, form posts elsewhere and being framed (clickjacking).
 *
 * Mode: report-only on Preview (watch the browser console before enforcing), enforced on Production and on a
 * developer's machine (so the smoke tests catch a page the policy breaks). `CSP_MODE` overrides either way.
 */

export interface HeaderEnv {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  CSP_MODE?: string;
  R2_S3_ENDPOINT?: string;
}

const RAZORPAY = ["https://checkout.razorpay.com", "https://api.razorpay.com"];

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(e: HeaderEnv): string {
  const dev = e.NODE_ENV === "development";
  const r2 = ["https://*.r2.cloudflarestorage.com", originOf(e.R2_S3_ENDPOINT)].filter(Boolean) as string[];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), "https://checkout.razorpay.com"],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Course pictures, reel covers and videos may be links to any https site; uploads are data: and blob: in the browser-only mode.
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", "data:", "blob:", ...r2, ...RAZORPAY, "https://lumberjack.razorpay.com"],
    // Lesson videos (YouTube, Vimeo, Loom, Drive or any https embed the centre adds), PDFs, Razorpay Checkout.
    "frame-src": ["'self'", "data:", "blob:", "https:"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // Google sign-in and Razorpay redirect after a form post.
    "form-action": ["'self'", "https://accounts.google.com", ...RAZORPAY],
    "frame-ancestors": ["'none'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (e.VERCEL_ENV) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function cspHeaderName(e: HeaderEnv): "Content-Security-Policy" | "Content-Security-Policy-Report-Only" {
  const mode = e.CSP_MODE ?? (e.VERCEL_ENV === "preview" ? "report-only" : "enforce");
  return mode === "report-only" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
}

export function securityHeaders(e: HeaderEnv): { key: string; value: string }[] {
  return [
    { key: cspHeaderName(e), value: contentSecurityPolicy(e) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: `camera=(), microphone=(), geolocation=(), usb=(), payment=(self ${RAZORPAY.map((o) => `"${o}"`).join(" ")})` },
    // Razorpay opens bank and UPI pages in popups that report back to this window, so popups keep their opener.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    ...(e.VERCEL_ENV ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
  ];
}
