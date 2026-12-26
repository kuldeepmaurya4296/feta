import { handler } from "@/server/http/handler";
import { ENQUIRY_LIMIT, enquiryInput, submitEnquiry, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

/** The public Contact form. 5 an hour per address. */
export const POST = handler({
  access: "public",
  input: enquiryInput,
  successStatus: 201,
  rateLimits: [{ rule: ENQUIRY_LIMIT, by: "ip" }],
  run: ({ input }) => whenAdminOn(() => submitEnquiry(input)),
});
