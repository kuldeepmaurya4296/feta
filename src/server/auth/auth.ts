import "server-only";
import NextAuth, { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { headers } from "next/headers";
import { ipAddress } from "@vercel/functions";
import { col } from "../db/collections";
import { apiAuthOn, env, googleConfigured } from "../env";
import { claimsForUser, claimsSchema, refreshClaims, revokeSession } from "./claims";
import { googleSignIn, otpSignIn, passwordSignIn, registrationSignIn, type SignInResult } from "./sign-in";
import { errorFields, log } from "../log";
import { findUserById } from "./users";

/**
 * NextAuth (Auth.js v5, decision A): JWT sessions (Credentials providers need them), no database adapter,
 * our own `users` collection. Config is built per request, so builds need no secrets.
 * The cookie carries only the claims in ./claims.ts; the default name/email/picture fields are dropped.
 */

class SignInError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

/** Until API sign-in is switched on, nobody can sign in through NextAuth (Production stays closed until M10). */
const closed = () => {
  throw new SignInError("closed");
};

const unwrap = (res: SignInResult) => {
  if (!res.ok) throw new SignInError(res.code);
  return { id: res.user._id, name: res.user.name };
};

const ipOf = (request: Request) => ipAddress(request) ?? "unknown";

function config(): NextAuthConfig {
  const e = env();
  const providers: NextAuthConfig["providers"] = [
    Credentials({
      id: "password",
      name: "Password",
      credentials: { identifier: {}, password: {} },
      authorize: async (credentials, request) => (apiAuthOn() ? unwrap(await passwordSignIn(credentials, ipOf(request))) : closed()),
    }),
    Credentials({
      id: "otp",
      name: "One-time code",
      credentials: { identifier: {}, code: {} },
      authorize: async (credentials, request) => (apiAuthOn() ? unwrap(await otpSignIn(credentials, ipOf(request))) : closed()),
    }),
    Credentials({
      id: "registration",
      name: "Just registered",
      credentials: { token: {} },
      authorize: async (credentials, request) => (apiAuthOn() ? unwrap(await registrationSignIn(credentials, ipOf(request))) : closed()),
    }),
  ];
  if (googleConfigured()) {
    providers.push(
      Google({
        clientId: e.GOOGLE_CLIENT_ID,
        clientSecret: e.GOOGLE_CLIENT_SECRET,
        authorization: { params: { scope: "openid email profile", prompt: "select_account" } },
      })
    );
  }

  return {
    secret: e.authSecret,
    trustHost: true,
    session: { strategy: "jwt", maxAge: e.SESSION_TTL_DAYS * 24 * 60 * 60 },
    pages: { signIn: "/login", error: "/login" },
    // Wrong passwords and codes are normal and already in authEvents; anything else goes to our redacted log.
    logger: {
      error(error) {
        if ((error as { type?: string }).type === "CredentialsSignin") return;
        log.error("authjs_error", { type: (error as { type?: string }).type, ...errorFields(error) });
      },
      warn(code) {
        log.warn("authjs_warning", { code });
      },
      debug() {},
    },
    providers,
    events: {
      async signOut(message) {
        const claims = "token" in message ? claimsSchema.safeParse(message.token) : null;
        if (claims?.success) await revokeSession(claims.data, e.SESSION_TTL_DAYS * 24 * 60 * 60);
      },
    },
    callbacks: {
      async signIn({ account, profile }) {
        if (!apiAuthOn()) return "/login?error=closed";
        if (account?.provider !== "google") return true;
        const res = await googleSignIn(
          { sub: account.providerAccountId, email: profile?.email, email_verified: profile?.email_verified as boolean | undefined, name: profile?.name },
          ipAddress(await headers()) ?? "unknown"
        );
        return res.ok ? true : `/login?error=${encodeURIComponent(res.code)}`;
      },
      async jwt({ token, user, account, trigger }) {
        if (account && user) {
          const doc =
            account.provider === "google"
              ? await col("users").findOne({ googleSub: account.providerAccountId })
              : await findUserById(String(user.id));
          if (!doc) return null;
          return claimsForUser(doc);
        }
        const claims = claimsSchema.safeParse(token);
        if (!claims.success) return null;
        return refreshClaims(claims.data, { trigger });
      },
      async session({ session, token }) {
        const claims = claimsSchema.safeParse(token);
        if (!claims.success) return session;
        const c = claims.data;
        // The browser sees ids, role and status only; never tokenVersion or the session id.
        return {
          ...session,
          user: {
            ...session.user,
            id: c.userId,
            role: c.role,
            status: c.status,
            studentId: c.studentId,
            facultyId: c.facultyId,
            secondStepPending: c.secondStepPending === true,
          },
        };
      },
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => config());
