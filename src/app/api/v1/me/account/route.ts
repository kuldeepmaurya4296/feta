import { handler } from "@/server/http/handler";
import { whenPaymentsOn } from "@/server/services/payments";
import { myAccount } from "@/server/services/people-read";

export const maxDuration = 10;

/** The signed-in student's own profile, courses and payments. */
export const GET = handler({
  access: "student",
  cache: "private",
  run: ({ user }) => whenPaymentsOn(() => myAccount(user!)),
});
