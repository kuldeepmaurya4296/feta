import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { officeSnapshot } from "@/server/services/office-settings";

export const maxDuration = 10;

/** Trainers, staff logins, enquiries, privacy requests, logs and settings, each for staff whose role allows it. */
export const GET = handler({
  access: "signed_in",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenAdminOn(() => officeSnapshot(user!)),
});
