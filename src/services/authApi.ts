import { getCsrfToken, signIn, signOut } from "next-auth/react";
import type { AccountRole, OtpChannel, UserAccount } from "@/data/types";
import { fail, ok, type Result } from "@/lib/result";
import {
  changePasswordSchema,
  otpRequestSchema,
  otpVerifySchema,
  parseInput,
  passwordSignInSchema,
  resetPasswordSchema,
} from "@/lib/schemas";
import type { AuthService } from "./auth";
import { run, type Store } from "./core";
import { api } from "./http";
import { API_PAYMENTS } from "@/lib/demo";

/**
 * Sign-in through the API (NEXT_PUBLIC_API_AUTH=true): NextAuth sets an httpOnly session cookie, then the
 * browser store follows that session so the rest of the app, still on browser data, knows who is signed in.
 * Same names, inputs and Result outputs as the browser version in ./auth.ts, so pages don't change.
 */

interface Me {
  userId: string;
  role: AccountRole;
  status: "active" | "disabled" | "pending_profile";
  name: string;
  hasPassword: boolean;
  studentId?: string;
  facultyId?: string;
  secondStepPending: boolean;
}

/** Sign-in failure codes from src/server/auth/sign-in.ts, as the pages should word them. */
const SIGN_IN_MESSAGES: Record<string, string> = {
  invalid_credentials: "Wrong email, phone, roll number or password.",
  use_otp: "Too many wrong passwords. Sign in with a one-time code for now.",
  blocked: "This account can't sign in right now. Please contact the FETA front desk.",
  rate_limited: "Too many tries. Please wait 15 minutes, or sign in with a one-time code.",
  code_invalid: "That code is not right. Check the latest message and try again.",
  code_expired: "This code has expired. Ask for a new one.",
  closed: "Sign-in isn't open on this site yet.",
};

/** Why Google sign-in sent the person back to /login (codes from src/server/auth/sign-in.ts). */
export const GOOGLE_ERRORS: Record<string, string> = {
  GoogleEmailNotVerified: "Google hasn't verified this email address. Use another way to sign in.",
  GoogleLinkNeedsCode: "Sign in once with a one-time code sent to this email, then Google sign-in will work.",
  GoogleAccountMismatch: "This email is linked to a different Google account.",
  AccountBlocked: "This account can't sign in right now. Please contact the FETA front desk.",
  GoogleSignInFailed: "Google sign-in didn't work. Please try again.",
  AccessDenied: "Google sign-in was cancelled or refused.",
  closed: "Sign-in isn't open on this site yet.",
  profile_incomplete: "Your registration isn't complete yet. Please contact the FETA front desk.",
};

/** Reads the session from the server and makes the browser store follow it. */
async function follow(store: Store): Promise<Result<UserAccount>> {
  const res = await api<Me>("/api/v1/auth/me");
  if (!res.ok) return res;
  const adopted = store.adoptServerSession(res.data);
  if (!adopted.ok) return adopted;
  const account = store.accounts.find((a) => a._id === res.data.userId);
  if (account) return ok(account);
  // A login the server made (website registration, M3): the store adds it on its next render.
  if (API_PAYMENTS && res.data.role === "student" && res.data.studentId) {
    return ok({ _id: res.data.userId, role: "student", name: res.data.name, email: "", phone: "", studentId: res.data.studentId, status: "active", createdAt: new Date().toISOString() });
  }
  return fail("not_found", "Your account isn't in this app's data yet.");
}

async function credentials(store: Store, provider: "password" | "otp", fields: Record<string, string>): Promise<Result<UserAccount>> {
  const res = await signIn(provider, { ...fields, redirect: false });
  if (!res || res.error) {
    const message = SIGN_IN_MESSAGES[res?.code ?? ""] ?? "Sign-in failed. Please try again.";
    return fail(res?.code === "rate_limited" ? "rate_limited" : "invalid", message, provider === "otp" ? "code" : "password");
  }
  return follow(store);
}

/**
 * Asks Auth.js to rewrite the session cookie (the jwt callback runs with trigger "update"), so a grant the
 * server just made (admin code accepted, new password) is written into this browser's cookie.
 */
async function refreshSessionCookie() {
  const csrfToken = await getCsrfToken();
  await fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ csrfToken, data: {} }),
  });
}

export function createApiAuthService(store: Store): AuthService {
  return {
    /** The server sends codes by email only until WhatsApp and SMS are built (M3). */
    otpChannels: (): OtpChannel[] => ["email"],

    signInWithPassword: async (input: { identifier: string; password: string }) => {
      const v = parseInput(passwordSignInSchema, input);
      return v.ok ? credentials(store, "password", v.data) : v;
    },

    /** Registration codes stay in the browser until registration moves to the API (M3). */
    requestOtp: async (input: { identifier: string; channel: string; purpose?: "login" | "reset" | "registration" }) => {
      const v = parseInput(otpRequestSchema, input);
      if (!v.ok) return v;
      if (v.data.purpose === "registration" && !API_PAYMENTS) return run(store, "public", () => store.requestOtp(v.data.identifier, v.data.channel, "registration"));
      return api<{ sentTo: string; demoCode?: string }>("/api/v1/auth/otp/request", { method: "POST", body: v.data });
    },

    verifyOtp: async (input: { identifier: string; code: string }) => {
      const v = parseInput(otpVerifySchema, input);
      return v.ok ? credentials(store, "otp", v.data) : v;
    },

    /** Sets the new password, then signs in with it, as the browser version does. */
    resetPassword: async (input: { identifier: string; code: string; password: string }) => {
      const v = parseInput(resetPasswordSchema, input);
      if (!v.ok) return v;
      const res = await api<true>("/api/v1/auth/password/reset", { method: "POST", body: v.data });
      if (!res.ok) return res;
      return credentials(store, "password", { identifier: v.data.identifier, password: v.data.password });
    },

    changePassword: async (input: { current: string; password: string }) => {
      const v = parseInput(changePasswordSchema, input);
      if (!v.ok) return v;
      const res = await api<true>("/api/v1/auth/password/change", { method: "POST", body: v.data });
      if (res.ok) await refreshSessionCookie();
      return res;
    },

    signOut: async (): Promise<Result<void>> => {
      await signOut({ redirect: false }).catch(() => undefined);
      store.signOut();
      return ok(undefined);
    },

    requestSecondStep: () => api<{ sentTo: string; demoCode?: string }>("/api/v1/auth/second-step/request", { method: "POST", body: {} }),

    verifySecondStep: async (input: { code: string }) => {
      const v = parseInput(otpVerifySchema.pick({ code: true }), input);
      if (!v.ok) return v;
      const res = await api<true>("/api/v1/auth/second-step/verify", { method: "POST", body: v.data });
      if (!res.ok) return res;
      await refreshSessionCookie();
      return follow(store);
    },

    /**
     * With registration on the API the server already signed the new student in (one-time token, see
     * paymentsApi.ts). Otherwise registration ran on browser data, so they are signed in there only.
     */
    signInAfterRegistration: (studentId: string) =>
      API_PAYMENTS ? Promise.resolve(ok(undefined)) : run(store, "public", () => store.signInRegisteredStudent(studentId)),

    googleAvailable: async () => {
      const res = await api<{ otp: OtpChannel[]; google: boolean }>("/api/v1/auth/channels");
      return res.ok && res.data.google;
    },

    /** Leaves for Google; the app shell picks the session up when the person comes back. */
    signInWithGoogle: async (next: string) => {
      await signIn("google", { redirectTo: next });
    },

    /** Turns `?error=` from a Google round trip into words for the page. */
    signInErrorMessage: (code: string | null) => (code ? (GOOGLE_ERRORS[code] ?? "Sign-in didn't work. Please try again.") : ""),

    /** The demo shortcut needs no password, so it never exists with API sign-in. */
    demoSignInAs: async (accountId: string) => {
      void accountId;
      return fail("forbidden", "Not available.");
    },

    /** On page load: the browser follows the server's session (signed out there means signed out here). */
    syncSession: async (): Promise<Result<UserAccount | null>> => {
      const res = await follow(store);
      if (res.ok) return res;
      if (res.error.code === "unauthenticated") {
        if (store.currentUser) store.signOut();
        return ok(null);
      }
      return res;
    },
  };
}
