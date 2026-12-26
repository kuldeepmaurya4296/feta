import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { notificationInput, updateNotificationSettings } from "@/server/services/office-settings";

export const maxDuration = 10;

/** Senders and which events send a message. Provider keys stay in the server's settings, never here. */
export const PUT = handler({
  access: "settings.manage",
  input: notificationInput,
  run: ({ user, input }) => whenAdminOn(() => updateNotificationSettings(user!, input)),
});
