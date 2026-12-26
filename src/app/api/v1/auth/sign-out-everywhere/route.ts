import { handler } from "@/server/http/handler";
import { signOutEverywhere } from "@/server/services/auth";

export const maxDuration = 10;

export const POST = handler({
  access: "signed_in",
  allowPendingProfile: true,
  allowSecondStepPending: true,
  rateLimits: [{ rule: { name: "sign-out-everywhere", limit: 5, windowSec: 60 * 60 }, by: "user" }],
  run: ({ user, ip }) => signOutEverywhere(user!, ip),
});
