import { handler } from "@/server/http/handler";
import { addStaffAccount, staffInput, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "staff.manage",
  input: staffInput,
  successStatus: 201,
  run: ({ user, input }) => whenAdminOn(() => addStaffAccount(user!, input)),
});
