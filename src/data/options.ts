import type { Coupon, PaymentMode } from "./types";

/**
 * Fixed lists used by forms, filters and checkout. Change them here and every page follows.
 * Records the admin edits in the app (courses, categories, levels, website text…) live in their own files.
 */

/** Discount codes accepted at online checkout. */
export const COUPONS: Coupon[] = [
  { code: "FETA20", percent: 20 },
  { code: "FAKHRI10", percent: 10 },
];

/** Students pay online by these methods, always the full due. */
export const ONLINE_PAYMENT_MODES: { mode: PaymentMode; hint: string }[] = [
  { mode: "UPI", hint: "GPay, PhonePe, Paytm" },
  { mode: "Card", hint: "Debit or credit card" },
  { mode: "Net Banking", hint: "All major banks" },
];

/** Payments recorded by admin at the FETA centre (part payments allowed). */
export const CENTRE_PAYMENT_MODES: PaymentMode[] = ["Cash", "UPI", "Card", "Bank Transfer", "Net Banking"];

// ---------------- Student admission form ----------------
export const GENDER_OPTIONS = ["Male", "Female", "Prefer not to say"];
export const CURRENT_STATUS_OPTIONS = [
  { value: "Student", label: "College Student" },
  { value: "Job Seeker", label: "Job Seeker / Fresher" },
  { value: "Working Professional", label: "Working Professional" },
  { value: "Business Owner", label: "Business Owner / Entrepreneur" },
];
export const DEFAULT_CAREER_GOAL = "Start an eCommerce Business";

/** Portfolio checklist for courses whose syllabus has none of its own. */
export const DEFAULT_PORTFOLIO = [
  { title: "Canva Brand Kit & A+ Content", detail: "Product infographics & banners" },
  { title: "Amazon Seller Catalog & Ads", detail: "Listings, keywords & campaign setup" },
  { title: "Live Marketplace Project", detail: "Reviewed by FETA mentors" },
  { title: "Official FETA Certificate", detail: "Awarded at certification ceremony" },
];

// ---------------- Course catalogue filters ----------------
/** min ≤ price ≤ max; a missing side is open-ended. */
export const PRICE_BUCKETS: { value: string; label: string; min?: number; max?: number }[] = [
  { value: "lt15", label: "Under ₹15,000", max: 14999 },
  { value: "15to20", label: "₹15,000 – ₹20,000", min: 15000, max: 20000 },
  { value: "gt20", label: "Above ₹20,000", min: 20001 },
];

// ---------------- Contact page ----------------
export const COUNSELLING_HOURS = "Monday to Saturday, 10:00 AM – 6:30 PM IST";
