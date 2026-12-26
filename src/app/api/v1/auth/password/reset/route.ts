import { handler } from "@/server/http/handler";
import { resetPassword, resetPasswordInput } from "@/server/services/auth";

export const maxDuration = 10;

export const POST = handler({
  access: "public",
  input: resetPasswordInput,
  rateLimits: [{ rule: { name: "password-reset-ip", limit: 20, windowSec: 15 * 60 }, by: "ip" }],
  run: ({ input, ip }) => resetPassword(input, ip),
});
