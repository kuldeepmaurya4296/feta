import { z } from "zod";
import { mediaUrl, recordId } from "./catalogue";

/** Website CMS fields (reels, FAQs, roadmap, landing text). Nested objects are strict. */

const text = (max: number, label = "This") => z.string().trim().max(max, `${label} is too long (max ${max} characters).`);
const required = (label: string, max: number) => text(max, label).min(1, `${label} is required.`);
const lines = (max: number, itemMax: number) => z.array(text(itemMax)).max(max);
const order = z.number().int().min(0).max(10_000);

export const reelFields = z.strictObject({
  title: required("Reel title", 120),
  description: text(500),
  tag: text(40),
  duration: text(20),
  gradient: text(200),
  thumbnailUrl: mediaUrl.optional(),
  videoUrl: mediaUrl.refine((v) => v.length > 0, "Add the video link."),
  order,
  published: z.boolean(),
});
export const reelPatchInput = reelFields.partial();

export const faqFields = z.strictObject({
  question: required("Question", 300),
  answer: required("Answer", 3000),
  category: text(60),
  order,
  published: z.boolean(),
});
export const faqPatchInput = faqFields.partial();

export const roadmapFields = z.strictObject({
  courseId: recordId.optional(),
  dayRange: text(60),
  title: required("Step title", 150),
  description: text(1000),
  tag: text(40),
  order,
  published: z.boolean(),
});
export const roadmapPatchInput = roadmapFields.partial();

/** Links in the public navbar: a page on this site or an https link, never `javascript:`. */
const navHref = z
  .string()
  .trim()
  .max(300)
  .refine((v) => (v.startsWith("/") && !v.startsWith("//")) || v.startsWith("#") || /^https:\/\/[^\s]+$/.test(v), "Use a page like /courses or an https:// link.");

const landingIcon = z.enum(["attendance", "lock", "book", "fees", "unlock", "award", "users", "video", "chart", "sparkles"]);

export const landingPatchInput = z.strictObject({
  hero: z
    .strictObject({
      badgeText: text(80),
      headlinePrefix: text(120),
      headlineHighlight1: text(80),
      headlineHighlight2: text(80),
      tagline: text(300),
      subheadline: text(600),
      enrollmentBenefitTitle: text(120),
      enrollmentBenefitText: text(400),
      highlights: lines(10, 120),
    })
    .optional(),
  heroPrimaryCta: text(40).optional(),
  heroSecondaryCta: text(40).optional(),
  programsBadge: text(80).optional(),
  programsTitle: text(150).optional(),
  offlineCardCta: text(40).optional(),
  reelsBadge: text(80).optional(),
  reelsTitle: text(150).optional(),
  reelsText: text(600).optional(),
  methodology: z
    .strictObject({
      badge: text(80),
      title: text(150),
      pillars: z
        .array(z.strictObject({ phase: text(40), label: text(60), title: text(120), text: text(600), points: lines(10, 200) }))
        .max(6),
    })
    .optional(),
  features: z
    .strictObject({
      badge: text(80),
      title: text(150),
      text: text(600),
      items: z.array(z.strictObject({ icon: landingIcon, title: text(120), text: text(400) })).max(12),
    })
    .optional(),
  roadmapBadge: text(80).optional(),
  roadmapTitle: text(150).optional(),
  roadmapCta: text(40).optional(),
  faqBadge: text(80).optional(),
  faqTitle: text(150).optional(),
  banner: z
    .strictObject({
      badge: text(80),
      title: text(150),
      text: text(600),
      points: lines(10, 200),
      primaryCta: text(40),
      secondaryCta: text(40),
    })
    .optional(),
  footerNote: text(600).optional(),
  navLinks: z.array(z.strictObject({ label: required("Link label", 40), href: navHref })).max(12).optional(),
  feePlans: z
    .strictObject({ payLaterTitle: text(120), payLaterText: text(400), payLaterBadge: text(40), fullText: text(400) })
    .optional(),
});
