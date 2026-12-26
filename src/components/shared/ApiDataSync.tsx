"use client";

import { useEffect, useRef } from "react";
import { useLMS } from "@/context/LMSContext";
import { API_ADMIN, API_CATALOGUE, API_CLASSROOM, API_LEARNING, API_PAYMENTS } from "@/lib/demo";
import { setServerReady } from "@/lib/syncStatus";
import { syncCatalogue } from "@/services/catalogueApi";
import { syncClassroom } from "@/services/classroomApi";
import { syncLearning } from "@/services/learningApi";
import { syncOffice } from "@/services/officeApi";
import { syncPeople } from "@/services/paymentsApi";

/**
 * With NEXT_PUBLIC_API_CATALOGUE on, loads courses and website content (and with NEXT_PUBLIC_API_PAYMENTS,
 * students, enrolments and fees) from the API once the browser data has
 * loaded, and again whenever a different person signs in or an admin enters the emailed code (staff get the
 * full copy, others the public one).
 * If the server can't be reached the pages keep showing this browser's copy.
 */
export function ApiDataSync() {
  const store = useLMS();
  const latest = useRef(store);
  useEffect(() => {
    latest.current = store;
  });
  const who = store.hydrated
    ? `${store.currentUser?._id ?? "guest"}:${store.currentUser?.role ?? ""}:${store.secondStepPending ? "pending" : "ok"}`
    : "";

  useEffect(() => {
    if (!API_CATALOGUE || !who) return;
    let current = true;
    setServerReady(false);
    const loads: Promise<unknown>[] = [syncCatalogue(latest.current)];
    // Students, enrolments and fees (M3): staff get their lists, a student their own records.
    if (API_PAYMENTS) loads.push(syncPeople(latest.current));
    // A student's progress, attempts, practicals, doubts and certificates (M4).
    // Attendance, live classes, notices, grades and certificates (M5), after the learning records so the
    // classroom copy (which also carries practicals and attempts for staff) is the one that stays.
    if (API_LEARNING)
      loads.push(
        syncLearning(latest.current).then(async () => {
          if (API_CLASSROOM) await syncClassroom(latest.current);
          // Trainers, staff logins, enquiries, privacy requests, logs and settings (M6).
          if (API_ADMIN) await syncOffice(latest.current);
        })
      );
    // Ready even if a part failed: the page then shows what it has, and its own error states.
    void Promise.allSettled(loads).then(() => current && setServerReady(true));
    return () => {
      current = false;
    };
  }, [who]);

  return null;
}
