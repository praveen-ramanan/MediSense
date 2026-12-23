"use client";

import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { inputClass } from "@/components/ui/Field";
import { cn } from "@/lib/utils";

export function MedicineAutocomplete({ value, onChange, id }: { value: string; onChange: (v: string) => void; id?: string }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const query = value.trim().toLowerCase();
  const [found, setFound] = useState<{ query: string; options: { label: string; generic: string }[] }>({ query: "", options: [] });
  const options = query.length >= 2 && query.startsWith(found.query) && found.query ? found.options.filter((o) => o.label.includes(query)) : [];

  useEffect(() => {
    if (query.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      // Suggestions are a convenience: if the call fails, typing the full name still works.
      api.searchMedicines(query, abort.signal).then((list) => setFound({ query, options: list }), () => {});
    }, 120);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  function pick(label: string) {
    onChange(label);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!open || options.length === 0) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, options.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter") { e.preventDefault(); pick(options[Math.min(highlight, options.length - 1)].label); }
        }}
        placeholder="Brand or generic, e.g. Coumadin"
        className={cn(inputClass, "min-h-11")}
      />
      {/* The list scrolls so that it never covers the Add button below. */}
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200">
          {options.map((o, i) => (
            <li
              key={o.label}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => { e.preventDefault(); pick(o.label); }}
              className={cn("flex min-h-11 cursor-pointer items-center justify-between px-3 text-sm", i === highlight ? "bg-indigo-50" : "hover:bg-slate-50")}
            >
              <span className="font-semibold capitalize">{o.label}</span>
              {o.label !== o.generic && <span className="text-xs capitalize text-slate-500">{o.generic}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
