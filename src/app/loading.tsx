export default function Loading() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
        Loading FETA LMS...
      </p>
    </div>
  );
}
