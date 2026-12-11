import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center dark:bg-slate-950">
      <FetaLogo size="md" />
      <div className="mt-8 max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
          <Compass className="h-3.5 w-3.5" /> 404 · Page Not Found
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-2 text-xs text-slate-500 leading-relaxed">
          The course, batch, or page URL may have moved or does not exist. Use one of the quick links below to continue.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/" className={buttonVariants({ size: "sm" })}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
          <Link
            href="/courses"
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Browse Programs
          </Link>
          <Link
            href="/student"
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            Student Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
