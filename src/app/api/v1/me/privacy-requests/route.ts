import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { createMyPrivacyRequest, myPrivacyRequests, privacyRequestInput } from "@/server/services/office-settings";

export const maxDuration = 10;

export const GET = handler({
  access: "student",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenAdminOn(() => myPrivacyRequests(user!)),
});

export const POST = handler({
  access: "student",
  input: privacyRequestInput,
  successStatus: 201,
  rateLimits: [{ rule: { name: "privacy-request", limit: 5, windowSec: 86400 }, by: "user" }],
  run: ({ user, input }) => whenAdminOn(() => createMyPrivacyRequest(user!, input)),
});
