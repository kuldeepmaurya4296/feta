import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { academyInput, updateAcademy } from "@/server/services/office-settings";

export const maxDuration = 10;

export const PUT = handler({
  access: "settings.manage",
  input: academyInput,
  run: ({ user, input }) => whenAdminOn(() => updateAcademy(user!, input)),
});
