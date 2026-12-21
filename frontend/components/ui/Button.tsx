import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-teal-500 to-indigo-600 text-white shadow-md shadow-indigo-500/20 hover:brightness-110",
  secondary: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
  outline: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
  ghost: "text-slate-600 hover:bg-slate-100",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}
