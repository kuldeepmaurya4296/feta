import type { AccountRole } from "@/data/types";

// What `useSession()` / `auth()` expose to pages (see src/server/auth/auth.ts, session callback).
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: AccountRole;
      status: "active" | "disabled" | "pending_profile";
      studentId?: string;
      facultyId?: string;
      secondStepPending: boolean;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}
