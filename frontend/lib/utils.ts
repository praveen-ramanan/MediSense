import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const AVATAR_COLORS = [
  "from-pink-500 to-rose-500",
  "from-violet-500 to-purple-600",
  "from-sky-500 to-indigo-500",
  "from-teal-400 to-emerald-500",
  "from-amber-400 to-orange-500",
  "from-fuchsia-500 to-pink-500",
];

/** Stable colour per patient id, so the same patient always gets the same avatar. */
export function avatarColor(id: number | string) {
  const n = typeof id === "number" ? id : [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
  return AVATAR_COLORS[Math.abs(n) % AVATAR_COLORS.length];
}
