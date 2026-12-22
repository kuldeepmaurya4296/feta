"use client";

import { useLMS } from "@/context/LMSContext";
import { createAuthService } from "./auth";
import { createCatalogueService } from "./catalogue";
import { createAttendanceService, createCertificatesService, createLiveService } from "./classroom";
import type { Store } from "./core";
import { createEnrollmentService } from "./enrollment";
import { createLearningService } from "./learning";
import { createPaymentsService } from "./payments";
import { createPeopleService } from "./people";
import { createSettingsService, createWebsiteService } from "./settings";

/** Every service, bound to the current store (and, later, to the API client). */
export function createServices(store: Store) {
  return {
    auth: createAuthService(store),
    catalogue: createCatalogueService(store),
    enrollment: createEnrollmentService(store),
    payments: createPaymentsService(store),
    learning: createLearningService(store),
    attendance: createAttendanceService(store),
    live: createLiveService(store),
    certificates: createCertificatesService(store),
    people: createPeopleService(store),
    website: createWebsiteService(store),
    settings: createSettingsService(store),
  };
}

export type Services = ReturnType<typeof createServices>;

/** Pages call this instead of store actions: `const { payments } = useServices()`. */
export function useServices(): Services {
  return createServices(useLMS());
}

export type { Page } from "./core";
