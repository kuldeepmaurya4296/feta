import type { Enquiry } from "./types";

/** Messages from the public Contact page. Admin answers them from the dashboard. */
export const initialEnquiries: Enquiry[] = [
  {
    _id: "enq_01",
    name: "Pooja Sharma",
    phone: "+91 98930 22110",
    email: "pooja.sharma@example.com",
    message: "Is there an evening batch for the 30-day Launchpad course? I work until 5 PM.",
    status: "new",
    createdAt: "2026-12-09T11:20:00Z",
  },
];
