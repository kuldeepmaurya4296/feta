import { handler } from "@/server/http/handler";
import { otpRequestInput, requestOtp } from "@/server/services/auth";

export const maxDuration = 10;

/** Sends a sign-in or reset code. Same answer whether or not the account exists. Limits inside the service. */
export const POST = handler({
  access: "public",
  input: otpRequestInput,
  run: ({ input, ip }) => requestOtp(input, ip),
});
