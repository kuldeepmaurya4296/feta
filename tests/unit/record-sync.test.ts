import { describe, expect, test } from "vitest";
import type { AttendanceRecord, LiveWatchLog } from "@/data/types";
import { applyChanges, recordKey, type RecordCollections, type SingleRecords } from "@/lib/recordSync";

const empty = (): RecordCollections & SingleRecords => ({
  batches: [],
  attendance: [],
  liveSessions: [],
  liveWatchLogs: [],
  announcements: [],
  guestLectures: [],
  assessments: [],
  assessmentResults: [],
  certificates: [],
  submissions: [],
  supportTickets: [],
  quizAttempts: [],
  moduleOverrides: [],
  faculty: [],
  accounts: [],
  enquiries: [],
  privacyRequests: [],
  activityLog: [],
  outbox: [],
  academy: { name: "FETA" } as never,
  billing: { gstEnabled: false } as never,
  notificationSettings: {} as never,
});
const mark = (id: string, studentId: string, status: AttendanceRecord["status"]) =>
  ({ _id: id, batchId: "b1", date: "2026-12-10", studentId, status, createdAt: "" }) as AttendanceRecord;
const visit = (id: string, studentId: string, sessionId = "s1") => ({ _id: id, sessionId, studentId, joinedAt: "" }) as LiveWatchLog;

describe("applyChanges", () => {
  test("put replaces by the record's key, not its id, and adds new ones", () => {
    const prev = { ...empty(), attendance: [mark("local_1", "stu_01", "absent"), mark("local_2", "stu_02", "present")] };
    const next = applyChanges(prev, { put: { attendance: [mark("srv_1", "stu_01", "present"), mark("srv_3", "stu_03", "late")] } });
    expect(next.attendance).toHaveLength(3);
    expect(next.attendance.find((a) => a.studentId === "stu_01")).toMatchObject({ _id: "srv_1", status: "present" });
    expect(prev.attendance[0].status).toBe("absent"); // the old state isn't changed
  });

  test("watch logs are replaced per student and class as a group", () => {
    const prev = { ...empty(), liveWatchLogs: [visit("a", "stu_01"), visit("b", "stu_01"), visit("c", "stu_02"), visit("d", "stu_01", "s2")] };
    const next = applyChanges(prev, { put: { liveWatchLogs: [visit("srv", "stu_01")] } });
    expect(next.liveWatchLogs.map((l) => l._id).sort()).toEqual(["c", "d", "srv"]);
  });

  test("set replaces a collection, remove drops by key or id, other collections are untouched", () => {
    const prev = { ...empty(), attendance: [mark("x", "stu_09", "present")], announcements: [{ _id: "n1" } as never] };
    const next = applyChanges(prev, {
      set: { attendance: [mark("a", "stu_01", "present"), mark("b", "stu_02", "present")] },
      remove: { attendance: [recordKey("attendance", mark("", "stu_02", "present"))], announcements: ["n1"] },
    });
    expect(next.attendance.map((a) => a._id)).toEqual(["a"]);
    expect(next.announcements).toEqual([]);
    expect(next.batches).toBe(prev.batches);
  });

  test("settings objects are replaced whole; accounts keep the browser's demo password hash", () => {
    const prev = { ...empty(), accounts: [{ _id: "acc_1", name: "Old", passwordHash: "demo" } as never] };
    const next = applyChanges(prev, { single: { academy: { name: "New" } as never }, put: { accounts: [{ _id: "acc_1", name: "New name" } as never] } });
    expect(next.academy).toEqual({ name: "New" });
    expect(next.billing).toBe(prev.billing);
    expect(next.accounts[0]).toMatchObject({ name: "New name", passwordHash: "demo" });
  });

  test("unknown collections in a server answer are ignored", () => {
    const prev = empty();
    const next = applyChanges(prev, { set: { students: [{ _id: "evil" }] } as never });
    expect("students" in next).toBe(false);
  });
});
