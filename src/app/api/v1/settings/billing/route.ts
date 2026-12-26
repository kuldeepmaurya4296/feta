import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { billingInput, updateBilling } from "@/server/services/office-settings";

export const maxDuration = 10;

export const PUT = handler({
  access: "settings.manage",
  input: billingInput,
  run: ({ user, input }) => whenAdminOn(() => updateBilling(user!, input)),
});
