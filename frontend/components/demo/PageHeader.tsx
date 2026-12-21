export function PageHeader({ kicker, title, children, action }: { kicker?: string; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {kicker && <p className="text-sm font-bold uppercase tracking-widest text-pink-500">{kicker}</p>}
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {children && <p className="mt-1 max-w-2xl text-slate-600">{children}</p>}
      </div>
      {action}
    </div>
  );
}
