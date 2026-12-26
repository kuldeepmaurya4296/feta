import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { verifyDocument, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "students.edit",
  run: ({ user, params }) => whenAdminOn(() => verifyDocument(user!, idParam(params, "id"), idParam(params, "docId"))),
});
