import { handler } from "@/server/http/handler";
import { whenPaymentsOn } from "@/server/services/payments";
import { staffPeople } from "@/server/services/people-read";

export const maxDuration = 15;

/** Students, enrolments and (with fees.view) payments for staff screens. Trainers get their batches only. */
export const GET = handler({
  access: "students.view",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenPaymentsOn(() => staffPeople(user!)),
});
