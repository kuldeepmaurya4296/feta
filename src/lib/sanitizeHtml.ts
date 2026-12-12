const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "code",
  "pre",
  "a",
  "span",
  "div",
]);

/**
 * Strips dangerous tags, event handlers, and unsafe URI schemes from rich-text HTML
 * before rendering it in the DOM.
 */
export function sanitizeHtml(input: string): string {
  if (!input) return "";

  // Drop dangerous container tags and their contents first
  let clean = input
    .replace(/<(script|style|iframe|object|embed|svg|math|form|textarea|select|option|button|input)[\s\S]*?>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|meta|link|base|input)[^>]*\/?>/gi, "");

  // Strip inline event handlers (onClick, onError, etc.) and style attributes
  clean = clean
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Keep only allowlisted tags and safe href attributes on <a>
  clean = clean.replace(/<\/?([a-z0-9-]+)((?:\s+[^>"']*(?:"[^"]*"|'[^']*'))*[^>]*)>/gi, (match, rawTag: string, attrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (match.startsWith("</")) return `</${tag}>`;

    if (tag === "a") {
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
      const safeHref = /^(https?:\/\/|mailto:|\/(?!\/))/i.test(rawHref) ? rawHref : "";
      if (!safeHref) return "<a>";
      const escapedHref = safeHref.replace(/"/g, "&quot;");
      return `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`;
    }

    return `<${tag}>`;
  });

  return clean;
}
