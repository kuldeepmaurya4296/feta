import { handler } from "@/server/http/handler";
import { changePassword, changePasswordInput } from "@/server/services/auth";

export const maxDuration = 10;

export const POST = handler({
  access: "signed_in",
  input: changePasswordInput,
  rateLimits: [{ rule: { name: "password-change", limit: 5, windowSec: 15 * 60 }, by: "user" }],
  run: ({ user, input, ip }) => changePassword(user!, input, ip),
});
