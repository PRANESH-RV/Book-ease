export default function ServiceCardSkeleton({ count = 3 }) {
  return (
    <div aria-label="Loading services" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status">
      {Array.from({ length: count }, (_, index) => (
        <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white" key={index}>
          <div className="aspect-[1.65] bg-slate-200" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-2/3 rounded bg-slate-200" />
            <div className="h-4 w-1/3 rounded bg-slate-100" />
            <div className="mt-5 h-8 rounded bg-slate-100" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading services…</span>
    </div>
  );
}
