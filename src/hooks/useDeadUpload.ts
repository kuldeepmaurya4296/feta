"use client";

import { useEffect, useState } from "react";

/**
 * True when a video or PDF was picked from the admin's computer and the page has been reloaded since:
 * browsers keep such files only until reload.
 */
export function useDeadUpload(url: string): boolean {
  const [deadUrl, setDeadUrl] = useState("");
  useEffect(() => {
    if (!url.startsWith("blob:")) return;
    let active = true;
    fetch(url).catch(() => active && setDeadUrl(url));
    return () => {
      active = false;
    };
  }, [url]);
  return deadUrl !== "" && deadUrl === url;
}
