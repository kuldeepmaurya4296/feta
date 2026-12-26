import { handler } from "@/server/http/handler";
import { createTicket, myTickets, TICKET_LIMIT, ticketInput, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const GET = handler({
  access: "student",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenLearningOn(() => myTickets(user!)),
});

export const POST = handler({
  access: "student",
  input: ticketInput,
  successStatus: 201,
  rateLimits: [{ rule: TICKET_LIMIT, by: "user" }],
  run: ({ user, input }) => whenLearningOn(() => createTicket(user!, input)),
});
