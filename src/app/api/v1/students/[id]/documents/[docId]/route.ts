import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { removeDocument, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const DELETE = handler({
  access: "students.edit",
  run: ({ user, params }) => whenAdminOn(() => removeDocument(user!, idParam(params, "id"), idParam(params, "docId"))),
});
