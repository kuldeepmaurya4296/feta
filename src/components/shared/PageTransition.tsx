"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";

function PageTransitionInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const [navigating, setNavigating] = useState(false);

  // Trigger subtle top progress bar when user clicks any internal link
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      const href = target.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("http") ||
        href.startsWith("tel:") ||
        href.startsWith("mailto:") ||
        target.target === "_blank"
      ) {
        return;
      }
      if (href !== pathname) {
        setNavigating(true);
      }
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(() => setNavigating(false), 260);
    return () => clearTimeout(t);
  }, [pathname]);

  return (
    <>
      {navigating && (
        <motion.div
          initial={prefersReduced ? false : { scaleX: 0.15, opacity: 1 }}
          animate={{ scaleX: 0.92, opacity: 1 }}
          transition={{ duration: prefersReduced ? 0 : 0.45, ease: "easeOut" }}
          className="fixed top-0 left-0 right-0 z-[70] h-[3px] origin-left bg-gradient-to-r from-teal-500 via-emerald-400 to-cyan-400 shadow-sm print:hidden"
        />
      )}
      <motion.div
        key={pathname}
        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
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
