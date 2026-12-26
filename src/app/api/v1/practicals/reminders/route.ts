import { handler } from "@/server/http/handler";
import { PRACTICAL_REMIND_LIMIT, whenClassroomOn } from "@/server/services/classroom";
import { practicalReminderInput, sendPracticalReminder } from "@/server/services/teaching";

export const maxDuration = 10;

export const POST = handler({
  access: "practicals.review",
  input: practicalReminderInput,
  rateLimits: [{ rule: PRACTICAL_REMIND_LIMIT, by: "user" }],
  run: ({ user, input }) => whenClassroomOn(() => sendPracticalReminder(user!, input)),
});
