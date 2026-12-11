import { CourseCategory } from "./types";

/** Icons admins can pick for a category (lucide-react names). */
export const CATEGORY_ICONS = [
  "ShoppingCart",
  "Rocket",
  "Palette",
  "Megaphone",
  "Monitor",
  "Briefcase",
  "GraduationCap",
  "BookOpen",
] as const;

/** Badge tints admins can pick; each maps to Tailwind classes in lib/courseFilters. */
export const CATEGORY_COLORS = ["teal", "emerald", "cyan", "amber", "rose", "slate"] as const;

/**
 * Starting categories only — admins add, rename, reorder, hide and delete
 * categories from Admin → Courses → Categories. Pages never hard-code these.
 */
export const initialCategories: CourseCategory[] = [
  {
    _id: "cat_amazon",
    name: "Amazon Marketplace",
    slug: "amazon-marketplace",
    description: "Seller Central, listings, ads, A+ Content and fulfilment on Amazon.",
    icon: "ShoppingCart",
    color: "teal",
    order: 1,
    published: true,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "cat_entrepreneurship",
    name: "Digital Commerce & Entrepreneurship",
    slug: "digital-commerce-entrepreneurship",
    description: "Full business programs: computers, design, Amazon in depth, marketing and launch.",
    icon: "Rocket",
    color: "emerald",
    order: 2,
    published: true,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "cat_design",
    name: "Computer, Canva & AI Skills",
    slug: "computer-canva-ai-skills",
    description: "Short skill courses on computers, Canva design and AI tools.",
    icon: "Palette",
    color: "cyan",
    order: 3,
    published: true,
    createdAt: "2026-11-01T08:00:00Z",
  },
];
