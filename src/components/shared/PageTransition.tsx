"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

function PageTransitionInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefersReduced = useReducedMotion();
  const [navigating, setNavigating] = useState(false);
  const [showPill, setShowPill] = useState(false);
  const pillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failSafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeKey = `${pathname}?${searchParams.toString()}`;

  // Trigger top progress bar + delayed loading indicator on internal link clicks
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const target = (e.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      const rawHref = target.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("http") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("mailto:") ||
        target.target === "_blank" ||
        target.hasAttribute("download")
      ) {
        return;
      }

      const targetPath = rawHref.split("?")[0].split("#")[0];
      if (targetPath && targetPath !== pathname) {
        setNavigating(true);
        if (pillTimerRef.current) clearTimeout(pillTimerRef.current);
        if (failSafeRef.current) clearTimeout(failSafeRef.current);

        // Only show the branded loading pill if navigation takes >180ms
        pillTimerRef.current = setTimeout(() => setShowPill(true), 180);
        // Fail-safe reset if navigation is aborted
        failSafeRef.current = setTimeout(() => {
          setNavigating(false);
          setShowPill(false);
        }, 6000);
      }
    };

    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("click", handleClick);
      if (pillTimerRef.current) clearTimeout(pillTimerRef.current);
      if (failSafeRef.current) clearTimeout(failSafeRef.current);
    };
  }, [pathname]);

  // Complete progress bar smoothly whenever route settles
  useEffect(() => {
    if (pillTimerRef.current) clearTimeout(pillTimerRef.current);
    if (failSafeRef.current) clearTimeout(failSafeRef.current);

    const t = setTimeout(() => {
      setNavigating(false);
      setShowPill(false);
    }, 180);
    return () => clearTimeout(t);
  }, [routeKey]);

  return (
    <>
      <AnimatePresence>
        {navigating && (
          <motion.div
            key="route-progress"
            initial={prefersReduced ? false : { scaleX: 0.12, opacity: 1 }}
            animate={{ scaleX: 0.9, opacity: 1 }}
            exit={{ scaleX: 1, opacity: 0 }}
            transition={{
              scaleX: { duration: prefersReduced ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: prefersReduced ? 0 : 0.2 },
            }}
            className="fixed top-0 left-0 right-0 z-[70] h-[3px] origin-left bg-gradient-to-r from-teal-500 via-emerald-400 to-cyan-400 shadow-sm print:hidden"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPill && (
          <motion.div
            key="route-pill"
            initial={prefersReduced ? false : { opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: prefersReduced ? 0 : 0.18 }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-4 left-1/2 z-[75] -translate-x-1/2 flex items-center gap-2 rounded-full border border-teal-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-lg backdrop-blur-md dark:border-teal-800/80 dark:bg-slate-900/95 dark:text-slate-100 print:hidden"
          >
            <span className="h-3.5 w-3.5 rounded-full border-2 border-teal-200 border-t-teal-600 animate-spin motion-reduce:animate-none dark:border-teal-800 dark:border-t-teal-400" />
            <span>Loading page…</span>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        key={pathname}
        initial={prefersReduced ? false : { opacity: 0.92 }}
        animate={{ opacity: 1 }}
        transition={{ duration: prefersReduced ? 0 : 0.16, ease: "easeOut" }}
        className="flex-1 flex flex-col min-h-0"
      >
        {children}
      </motion.div>
    </>
  );
}

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="flex-1 flex flex-col min-h-0">{children}</div>}>
      <PageTransitionInner>{children}</PageTransitionInner>
    </Suspense>
  );
}
