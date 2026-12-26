import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { listTickets } from "@/server/services/teaching";

export const maxDuration = 10;

export const GET = handler({
  access: "support.manage",
  cache: "private",
  run: ({ user }) => whenClassroomOn(() => listTickets(user!)),
});
