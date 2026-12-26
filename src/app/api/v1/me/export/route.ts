import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { exportMyData } from "@/server/services/office-settings";

export const maxDuration = 10;

/** Only the signed-in student's own data. */
export const GET = handler({
  access: "student",
  cache: "private",
  rateLimits: [{ rule: { name: "data-export", limit: 10, windowSec: 86400 }, by: "user" }],
  run: ({ user }) => whenAdminOn(() => exportMyData(user!)),
});
