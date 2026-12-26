"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

function isPortalPath(pathname: string) {
  return pathname.startsWith("/admin") || pathname.startsWith("/student");
}

/**
 * Enables Lenis smooth scrolling on public marketing/auth pages only;
 * `/admin/*` and `/student/*` portals keep native scrolling.
 */
export function PublicSmoothScroll() {
  const pathname = usePathname() || "/";
  const active = !isPortalPath(pathname);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let rafId = 0;
    let destroyLenis: (() => void) | undefined;

    void import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      const lenis = new Lenis({
        duration: 1.1,
        smoothWheel: true,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        prevent: (node) => Boolean(node.closest('[role="dialog"], [data-lenis-prevent]')),
      });
      destroyLenis = () => lenis.destroy();

      const raf = (time: number) => {
        if (cancelled) return;
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      destroyLenis?.();
    };
  }, [active]);

  return null;
}
