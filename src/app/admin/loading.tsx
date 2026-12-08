export default function AdminLoading() {
  return (
    <div className="p-6 space-y-6 animate-pulse">
      <div className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80" />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
    </div>
  );
}
