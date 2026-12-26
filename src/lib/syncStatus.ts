"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the first load from the API has finished for the person now signed in (ApiDataSync sets it).
 * The portals wait for it in API-only mode, so a page never shows data from before the reload.
 */
let ready = false;
const listeners = new Set<() => void>();

export function setServerReady(value: boolean) {
  if (ready === value) return;
  ready = value;
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useServerReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => false);
}
