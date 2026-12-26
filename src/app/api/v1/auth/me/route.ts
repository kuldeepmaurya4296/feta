import { handler } from "@/server/http/handler";
import { me } from "@/server/services/auth";

export const maxDuration = 10;

/**
 * The signed-in user, for the app shell. Allowed before the admin code and before the Google profile is done.
 * Always re-reads the account (one indexed read), because the shell trusts this answer: a disabled account or
 * "sign out everywhere" ends the browser session on the next page load, not 5 minutes later.
 */
export const GET = handler({
  access: "signed_in",
  fresh: true,
  allowSecondStepPending: true,
  allowPendingProfile: true,
  cache: "private",
  run: ({ user }) => me(user!),
});
