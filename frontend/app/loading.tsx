export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-64 animate-pulse rounded-xl bg-gradient-to-r from-indigo-100 to-pink-100" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/80" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-white/80" />
    </div>
  );
}
