import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteEnquiry, enquiryPatch, updateEnquiry, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PATCH = handler({
  access: "enquiries.manage",
  input: enquiryPatch,
  run: ({ user, params, input }) => whenAdminOn(() => updateEnquiry(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "enquiries.manage",
  run: ({ user, params }) => whenAdminOn(() => deleteEnquiry(user!, idParam(params, "id"))),
});
