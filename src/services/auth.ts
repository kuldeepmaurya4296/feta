import { DEMO_MODE } from "@/lib/demo";
import { otpChannels } from "@/lib/messaging";
import { fail } from "@/lib/result";
import {
  changePasswordSchema,
  otpRequestSchema,
  otpVerifySchema,
  parseInput,
  passwordSignInSchema,
  resetPasswordSchema,
} from "@/lib/schemas";
import { run, type Store } from "./core";

/** Sign-in, codes, passwords and sessions. API: /api/auth/* (the server sets an httpOnly session cookie). */
export function createAuthService(store: Store) {
  return {
    /** Ways a code can be sent right now (depends on which message providers are set up). */
    otpChannels: () => otpChannels(store.notificationSettings),

    signInWithPassword: (input: { identifier: string; password: string }) =>
      run(store, "public", () => {
        const v = parseInput(passwordSignInSchema, input);
        return v.ok ? store.signInWithPassword(v.data.identifier, v.data.password) : v;
      }),

    /** `purpose: "registration"` sends a code to the email or phone typed on a registration form (no account yet). */
    requestOtp: (input: { identifier: string; channel: string; purpose?: "login" | "reset" | "registration" }) =>
      run(store, "public", () => {
        const v = parseInput(otpRequestSchema, input);
        return v.ok ? store.requestOtp(v.data.identifier, v.data.channel, v.data.purpose) : v;
      }),

    verifyOtp: (input: { identifier: string; code: string }) =>
      run(store, "public", () => {
        const v = parseInput(otpVerifySchema, input);
        return v.ok ? store.verifyOtpAndSignIn(v.data.identifier, v.data.code) : v;
      }),

    resetPassword: (input: { identifier: string; code: string; password: string }) =>
      run(store, "public", () => {
        const v = parseInput(resetPasswordSchema, input);
        return v.ok ? store.resetPasswordWithOtp(v.data.identifier, v.data.code, v.data.password) : v;
      }),

    changePassword: (input: { current: string; password: string }) =>
      run(store, "signed_in", () => {
        const v = parseInput(changePasswordSchema, input);
        return v.ok ? store.changePassword(v.data.current, v.data.password) : v;
      }),

    signOut: () => run(store, "public", () => store.signOut()),

    /** Admin second step: emails the code an admin enters after signing in. API: POST /api/v1/auth/second-step/request. */
    requestSecondStep: () => run(store, "public", () => store.requestSecondStep()),

    /** Admin second step: checks the code and opens the admin panel. API: POST /api/v1/auth/second-step/verify. */
    verifySecondStep: (input: { code: string }) =>
      run(store, "public", () => {
        const v = parseInput(otpVerifySchema.pick({ code: true }), input);
        return v.ok ? store.verifySecondStep(v.data.code) : v;
      }),

    /** After self-registration on the website the new student is signed in (the API returns the session). */
    signInAfterRegistration: (studentId: string) => run(store, "public", () => store.signInRegisteredStudent(studentId)),

    /** Demo only: sign in as a sample account without a password. */
    demoSignInAs: (accountId: string) =>
      run(store, "public", () => (DEMO_MODE ? store.demoSignInAs(accountId) : fail("forbidden", "Not available."))),
  };
}
