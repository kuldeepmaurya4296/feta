"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ChevronDown,
  GraduationCap,
  LogIn,
  Menu,
  Monitor,
  Moon,
  Shield,
  Sun,
  UserPlus,
  X,
} from "lucide-react";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { cn } from "@/lib/utils";

export function PublicNavbar({ transparentOverHero = false }: { transparentOverHero?: boolean }) {
  const pathname = usePathname();
  // Links come from Website CMS → Landing Text; page links (no "#") highlight on their route.
  const navLinks = useLMS().landing.navLinks.map((l) => ({
    ...l,
    match: l.href.startsWith("/") && !l.href.includes("#") && l.href !== "/" ? l.href : undefined,
  }));
  const { theme, setTheme } = useTheme();
  const prefersReduced = useReducedMotion();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 40);
      if (transparentOverHero && y > 160) {
        setNavHidden(y > lastY);
      } else {
        setNavHidden(false);
      }
      lastY = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [transparentOverHero]);

  const isTransparent = transparentOverHero && !scrolled && !mobileOpen;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  return (
    <>
    <header
      className={cn(
        "z-40 w-full transition-all duration-300",
        transparentOverHero ? "fixed top-0 left-0 right-0" : "sticky top-0",
        navHidden ? "-translate-y-full" : "translate-y-0",
        isTransparent
          ? "border-b border-transparent bg-transparent"
          : "border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" onClick={() => setMobileOpen(false)}>
          <FetaLogo size="sm" inverted={isTransparent} />
        </Link>

        <nav
          className={cn(
            "hidden md:flex items-center gap-6 text-sm font-semibold transition-colors",
            isTransparent
              ? "text-white/90"
              : "text-slate-600 dark:text-slate-300"
          )}
        >
          {navLinks.map((item) => {
            const active = item.match && pathname.startsWith(item.match);
            return (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                className={cn(
                  "transition-colors",
                  isTransparent
                    ? "hover:text-teal-300"
                    : "hover:text-teal-600",
                  active &&
                    (isTransparent
                      ? "text-teal-300 font-bold"
                      : "text-teal-600 dark:text-teal-400 font-bold")
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {/* Unified Portal & Preferences Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <Button
              type="button"
              size="sm"
              onClick={() => setDropdownOpen((v) => !v)}
              aria-expanded={dropdownOpen}
              aria-haspopup="menu"
              className={cn(
                "gap-2",
                isTransparent &&
                  "border border-white/30 bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
              )}
            >
              <span>Portal &amp; Menu</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform duration-200",
                  dropdownOpen && "rotate-180"
                )}
              />
            </Button>

            {dropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Theme Selector Row */}
                <div className="px-2.5 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Theme
                  </p>
                  <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
                    {[
                      { id: "light", label: "Light", icon: Sun },
                      { id: "dark", label: "Dark", icon: Moon },
                      { id: "system", label: "System", icon: Monitor },
                    ].map((t) => {
                      const Icon = t.icon;
                      const active = theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setTheme(t.id)}
                          className={cn(
                            "flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer",
                            active
                              ? "bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300"
                              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

                {/* Auth & Registration Links */}
                <div className="space-y-0.5">
                  <Link
                    href="/login"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <LogIn className="h-4 w-4 text-slate-500" />
                    <span>Sign In</span>
                  </Link>
                  <Link
                    href="/register"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/50"
                  >
                    <span className="flex items-center gap-2.5">
                      <UserPlus className="h-4 w-4 text-teal-600" />
                      <span>Registration</span>
                    </span>
                    <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      ₹0 Fee
                    </span>
                  </Link>
                </div>

                <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

                {/* Portals */}
                <div className="space-y-0.5">
                  <Link
                    href="/student"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <GraduationCap className="h-4 w-4 text-teal-600" />
                    <span>Student Portal</span>
                  </Link>
                  <Link
                    href="/admin"
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Shield className="h-4 w-4 text-slate-900 dark:text-teal-400" />
                    <span>Admin Panel</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            className={cn("h-11 w-11 md:hidden", isTransparent && "text-white hover:bg-white/15")}
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>
    </header>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={prefersReduced ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={prefersReduced ? undefined : { x: "-100%" }}
              transition={prefersReduced ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 34, mass: 0.9 }}
              className="relative z-10 flex h-dvh w-[min(82vw,320px)] flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-800">
                <Link href="/" onClick={() => setMobileOpen(false)}>
                  <FetaLogo size="sm" />
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4">
                <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Explore
                </p>
                <div className="flex flex-col gap-1 text-sm font-semibold">
                  {navLinks.map((item) => {
                    const active = Boolean(item.match && pathname.startsWith(item.match));
                    return (
                      <Link
                        key={`${item.href}-${item.label}`}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-[44px] items-center rounded-xl px-3.5 py-2.5 transition-colors",
                          active
                            ? "bg-teal-50 text-teal-700 font-bold dark:bg-teal-950/60 dark:text-teal-300"
                            : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                        )}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-100 p-4 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <LogIn className="h-4 w-4" /> Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-3 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
                  >
                    <UserPlus className="h-4 w-4" /> Register
                  </Link>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
