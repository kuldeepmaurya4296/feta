"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Award, CheckCircle2, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";

interface AcademyBannerProps {
  onEnrollClick: () => void;
}

export function AcademyBanner({ onEnrollClick }: AcademyBannerProps) {
  const { banner } = useLMS().landing;
  const prefersReducedMotion = useReducedMotion();
  return (
    <section className="py-16 bg-white dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.45 }}
          className="relative overflow-hidden rounded-3xl border border-teal-200/70 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-6 text-white shadow-lg sm:p-10 lg:p-12"
        >
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-orange-500/15 blur-3xl" />

          <div className="relative grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-xs font-bold text-teal-300">
                <Sparkles className="h-3.5 w-3.5" /> {banner.badge}
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-4xl">
                {banner.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {banner.text}
              </p>

              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-teal-200">
                {banner.points.map((pt, i) => (
                  <span key={`${i}-${pt}`} className="inline-flex items-center gap-1.5">
                    {i % 2 === 0 ? (
                      <CheckCircle2 className="h-4 w-4 text-teal-400" />
                    ) : (
                      <Award className="h-4 w-4 text-orange-400" />
                    )}{" "}
                    {pt}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-4 lg:flex-col">
              <Button variant="accent" size="lg" onClick={onEnrollClick} className="w-full">
                {banner.primaryCta}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Link
                href="/courses"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className:
                    "w-full border-white/25 bg-white/10 text-white hover:bg-white/20 dark:border-white/25 dark:bg-white/10 dark:text-white",
                })}
              >
                {banner.secondaryCta}
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
