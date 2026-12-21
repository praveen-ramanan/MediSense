"use client";

import { useState } from "react";
import { X } from "lucide-react";

const CHIP_COLORS = [
  "bg-teal-100 text-teal-800 ring-teal-200",
  "bg-indigo-100 text-indigo-800 ring-indigo-200",
  "bg-pink-100 text-pink-800 ring-pink-200",
  "bg-amber-100 text-amber-800 ring-amber-200",
  "bg-violet-100 text-violet-800 ring-violet-200",
  "bg-sky-100 text-sky-800 ring-sky-200",
];

/** Split pasted or typed text into medicine names (newlines, commas, semicolons). */
export function splitMedicineNames(text: string): string[] {
  return text
    .split(/[\n,;]/)
    .map((n) => n.trim())
    .filter(Boolean);
}

/** Add names to the list, skipping case-insensitive duplicates. */
export function addUnique(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing.map((n) => n.toLowerCase()));
  const out = [...existing];
  for (const name of incoming) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export function MedicineChipsInput({
  value,
  onChange,
  draft,
  onDraftChange,
}: {
  value: string[];
  onChange: (names: string[]) => void;
  draft: string;
  onDraftChange: (text: string) => void;
}) {
  const [focused, setFocused] = useState(false);

  function commit(text: string) {
    const names = splitMedicineNames(text);
    if (names.length) onChange(addUnique(value, names));
    onDraftChange("");
  }

  return (
    <div
      className={`flex min-h-24 flex-wrap content-start items-start gap-2 rounded-xl border bg-white p-2.5 transition ${
        focused ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200"
      }`}
    >
      {value.map((name, idx) => (
        <span
          key={name}
          className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-sm font-medium ring-1 ${
            CHIP_COLORS[idx % CHIP_COLORS.length]
          }`}
        >
          {name}
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => onChange(value.filter((n) => n !== name))}
            className="rounded-full p-0.5 hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
      <input
        aria-label="Medicine name"
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          if (draft.trim()) commit(draft);
        }}
        onChange={(e) => {
          const text = e.target.value;
          if (/[,;\n]/.test(text)) commit(text);
          else onDraftChange(text);
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[,;\n]/.test(text)) {
            e.preventDefault();
            commit(draft + text);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        placeholder={value.length ? "Add another…" : "Type a medicine and press Enter"}
        className="min-w-40 flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-slate-400"
      />
    </div>
  );
}
