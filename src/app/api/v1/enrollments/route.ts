import { handler } from "@/server/http/handler";
import { enrollInput, enrollStudent } from "@/server/services/registration";
import { whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const POST = handler({
  access: "students.register",
  input: enrollInput,
  successStatus: 201,
  run: ({ user, input }) => whenPaymentsOn(() => enrollStudent(user!, input)),
});
