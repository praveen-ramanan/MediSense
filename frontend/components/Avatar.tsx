import { avatarColor, cn, initials } from "@/lib/utils";

export function Avatar({ id, name, size = "md" }: { id: number | string; name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br font-bold text-white shadow-sm",
        avatarColor(id),
        size === "lg" ? "h-16 w-16 text-xl" : size === "sm" ? "h-8 w-8 rounded-xl text-xs" : "h-10 w-10 text-sm"
      )}
    >
      {initials(name) || "?"}
    </span>
  );
}
