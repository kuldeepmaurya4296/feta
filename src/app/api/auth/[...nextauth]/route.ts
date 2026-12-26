import { handlers } from "@/server/auth/auth";

export const maxDuration = 10;

/** NextAuth's own routes: sign-in callbacks, session, CSRF token, sign-out (06-auth-security.md §1). */
export const { GET, POST } = handlers;
