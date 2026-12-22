"use client";

import { useEffect } from "react";

/**
 * Puts the record's name in the browser tab (e.g. a batch or course) instead of the page's
 * generic title. Next.js writes its own title after the page renders, so the name is put back
 * whenever that happens while this page is open. On leaving, the generic title comes back.
 */
export function useDocumentTitle(name: string | undefined) {
  useEffect(() => {
    if (!name) return;
    const mine = `${name} | FETA LMS`;
    const path = window.location.pathname;
    let generic = document.title;
    const apply = () => {
      // Another page is opening: its own title wins.
      if (window.location.pathname !== path) return observer.disconnect();
      if (document.title !== mine) {
        generic = document.title;
        document.title = mine;
      }
    };
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    apply();
    return () => {
      observer.disconnect();
      if (document.title === mine) document.title = generic;
    };
  }, [name]);
}
