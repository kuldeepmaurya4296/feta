import type { BillingSettings, Coupon, NotificationSettings } from "./types";

/**
 * Message providers. In the demo, email and WhatsApp count as set up and SMS does not, so the app shows how
 * messages and OTP options follow whatever is configured. The real values come from the server's environment.
 */
export const initialNotificationSettings: NotificationSettings = {
  email: { configured: true, sender: "noreply@learnatfeta.com" },
  whatsapp: { configured: true, sender: "+91 89826 75004" },
  sms: { configured: false, sender: "FETAIN" },
  events: {
    otp: true,
    registration: true,
    fee_receipt: true,
    batch_assigned: true,
    live_reminder: true,
    password_reset: true,
    fee_reminder: true,
    practical_due: true,
    security_alert: true,
  },
};

/** GST is off until the academy adds its GSTIN in Admin → Settings → Billing. */
export const initialBillingSettings: BillingSettings = {
  gstEnabled: false,
  legalName: "Fakhri IT Services",
  gstin: "",
  hsnSac: "999293",
  ratePercent: 18,
  pricesIncludeGst: true,
  splitType: "cgst_sgst",
};

export const initialCoupons: Coupon[] = [
  { _id: "cpn_feta20", code: "FETA20", percent: 20, active: true, createdAt: "2026-10-01T09:00:00Z" },
  {
    _id: "cpn_fakhri10",
    code: "FAKHRI10",
    percent: 10,
    active: true,
    usageLimit: 100,
    createdAt: "2026-10-01T09:00:00Z",
  },
];
