import type { ActivityEntity, MessageChannel } from "@/data/types";
import { API_ADMIN, API_CATALOGUE, DEMO_MODE } from "@/lib/demo";
import { createApiWebsiteService } from "./catalogueApi";
import { apiOfficeSettings, type JobStatus } from "./officeApi";
import { fail, ok, type Result } from "@/lib/result";
import { billingSchema, parseInput } from "@/lib/schemas";
import { matches, me, paginate, run, wrap, type Store } from "./core";

export interface ActivityQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  entity?: ActivityEntity;
  actorId?: string;
  from?: string;
  to?: string;
}

/** Public website content. API: /api/v1/website/*. */
function createBrowserWebsiteService(store: Store) {
  const manage = <K extends keyof Store>(key: K) => wrap(store, "website.manage", key);
  return {
    updateLanding: manage("updateLanding"),
    addReel: manage("addReel"),
    updateReel: manage("updateReel"),
    deleteReel: manage("deleteReel"),
    toggleReelPublish: manage("toggleReelPublish"),
    addFaq: manage("addFaq"),
    updateFaq: manage("updateFaq"),
    deleteFaq: manage("deleteFaq"),
    addRoadmapStep: manage("addRoadmapStep"),
    updateRoadmapStep: manage("updateRoadmapStep"),
    deleteRoadmapStep: manage("deleteRoadmapStep"),
  };
}

export type WebsiteService = ReturnType<typeof createBrowserWebsiteService>;

/** The API version when NEXT_PUBLIC_API_CATALOGUE is on, else the browser store. */
export function createWebsiteService(store: Store): WebsiteService {
  return API_CATALOGUE ? createApiWebsiteService(store) : createBrowserWebsiteService(store);
}

/**
 * Academy rules, billing, messages, privacy requests and the activity log.
 * API: /api/settings/*, /api/privacy-requests, /api/activity, /api/messages.
 */
export function createSettingsService(store: Store) {
  return {
    updateAcademy: wrap(store, "settings.manage", "updateAcademy"),
    updateNotificationSettings: wrap(store, "settings.manage", "updateNotificationSettings"),
    updateBilling: (input: Parameters<Store["updateBilling"]>[0]) =>
      run(store, "settings.manage", () => {
        const v = parseInput(billingSchema, { ...store.billing, ...input });
        return v.ok ? store.updateBilling(v.data) : v;
      }),

    // ---- Privacy (DPDP Act) ----
    requestMyDataDeletion: (reason?: string) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.createPrivacyRequest(who.data.student._id, "deletion", reason) : who;
      }),
    exportMyData: () =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? ok(store.exportStudentData(who.data.student._id)) : who;
      }),
    exportStudentData: (studentId: string) => run(store, "privacy.manage", () => ok(store.exportStudentData(studentId))),
    resolvePrivacyRequest: wrap(store, "privacy.manage", "resolvePrivacyRequest"),

    // Scheduled jobs exist only on the server; the panel hides this part without the API.
    jobStatus: async (): Promise<Result<JobStatus>> => fail("unavailable", "Scheduled jobs run on the server."),

    // ---- Logs ----
    listActivity: (q: ActivityQuery = {}) =>
      run(store, "activity.view", () => {
        const items = store.activityLog
          .filter(
            (a) =>
              (!q.entity || a.entity === q.entity) &&
              (!q.actorId || a.actorId === q.actorId) &&
              (!q.from || a.at.slice(0, 10) >= q.from) &&
              (!q.to || a.at.slice(0, 10) <= q.to) &&
              matches(q.search ?? "", a.summary, a.actorName)
          )
          .sort((a, b) => b.at.localeCompare(a.at));
        return ok(paginate(items, q.page, q.pageSize));
      }),
    listMessages: (q: { page?: number; pageSize?: number; search?: string; channel?: MessageChannel } = {}) =>
      run(store, "settings.manage", () => {
        const items = store.outbox
          .filter((m) => (!q.channel || m.channel === q.channel) && matches(q.search ?? "", m.recipientName, m.to, m.subject, m.body))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return ok(paginate(items, q.page, q.pageSize));
      }),

    // ---- Demo data (browser only; removed with the backend) ----
    exportBackup: () => run(store, "settings.manage", () => (DEMO_MODE ? ok(store.exportStateJson()) : fail("forbidden", "Not available."))),
    importBackup: (json: string) =>
      run(store, "settings.manage", () => (DEMO_MODE ? store.importStateJson(json) : fail("forbidden", "Not available."))),
    resetDemoData: () => run(store, "settings.manage", () => (DEMO_MODE ? store.resetDemoData() : fail("forbidden", "Not available."))),
    ...(API_ADMIN ? apiOfficeSettings(store) : {}),
  };
}
