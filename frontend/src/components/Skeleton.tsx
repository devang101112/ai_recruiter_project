export function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 p-4 border-b border-slate-100 dark:border-slate-800">
      <div className="skeleton w-10 h-10 rounded-full" />
      <div className="flex-1 space-y-2">
        <div className="skeleton h-3 w-1/3 rounded" />
        <div className="skeleton h-2.5 w-1/2 rounded" />
      </div>
      <div className="skeleton h-6 w-14 rounded-full" />
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
      <div className="skeleton h-3 w-1/2 rounded" />
      <div className="skeleton h-8 w-1/3 rounded" />
      <div className="skeleton h-2 w-full rounded" />
    </div>
  );
}
