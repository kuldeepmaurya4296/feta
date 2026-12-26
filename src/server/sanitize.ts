import "server-only";
import sanitize from "sanitize-html";

/**
 * Rich text (lesson notes, lesson content) is cleaned on the server before it is saved, with the same
 * allowlist as the browser editor (src/lib/sanitizeHtml.ts): a browser check alone can be skipped by calling
 * the API directly. Links keep only https, http, mailto or a path on this site, and always open safely.
 */
const ALLOWED_TAGS = [
  "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "code", "pre", "a", "span", "div",
];

const OPTIONS: sanitize.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: { a: ["href", "target", "rel"] },
  allowedSchemes: ["https", "http", "mailto"],
  allowedSchemesAppliedToAttributes: ["href"],
  allowProtocolRelative: false,
  // Script and style contents are dropped, not shown as text.
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed", "svg", "math"],
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => {
      const href = (attribs.href ?? "").trim();
      const safe = /^(https?:\/\/|mailto:|\/(?![/\\]))/i.test(href) ? href : "";
      return safe
        ? { tagName, attribs: { href: safe, target: "_blank", rel: "noopener noreferrer" } }
        : { tagName, attribs: {} as Record<string, string> };
    },
  },
};

export function cleanHtml(input: string): string {
  return input ? sanitize(input, OPTIONS) : "";
}
