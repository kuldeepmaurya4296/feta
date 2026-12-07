"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { GraduationCap, Moon, Shield, Sun } from "lucide-react";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PublicNavbar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const isCourses = pathname.startsWith("/courses");

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/">
          <FetaLogo size="sm" />
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Link
            href="/#methodology"
            className="hover:text-teal-600 transition-colors"
          >
            Methodology
          </Link>
          <Link
            href="/courses"
            className={cn(
              "transition-colors hover:text-teal-600",
              isCourses && "text-teal-600 dark:text-teal-400 font-bold"
            )}
          >
            Courses
          </Link>
          <Link
            href="/#features"
            className="hover:text-teal-600 transition-colors"
          >
            LMS Features
          </Link>
          <Link
            href="/#roadmap"
            className="hover:text-teal-600 transition-colors"
          >
            45-Day Roadmap
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label="Toggle theme"
          >
            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          </Button>
          <Link href="/login">
            <Button variant="ghost" size="sm" className="hidden md:inline-flex">
              Sign In
            </Button>
          </Link>
          <Link href="/register">
            <Button size="sm" className="hidden sm:inline-flex">
              Register Free
            </Button>
          </Link>
          <Link href="/student">
            <Button variant="outline" size="sm" className="hidden sm:inline-flex">
              <GraduationCap className="h-4 w-4 text-teal-600" /> Student Portal
            </Button>
          </Link>
          <Link href="/admin">
            <Button variant="navy" size="sm">
              <Shield className="h-4 w-4" /> Admin Panel
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
