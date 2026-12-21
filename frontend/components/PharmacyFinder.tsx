"use client";

import { useState } from "react";
import {
  Clock,
  Crosshair,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  TriangleAlert,
} from "lucide-react";
import {
  type LatLng,
  type Pharmacy,
  directionsUrl,
  formatDistance,
  formatEta,
  overpassQuery,
  parseOverpass,
  radarPosition,
  samplePharmacies,
} from "@/lib/geo";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const OVERPASS_URL = process.env.NEXT_PUBLIC_OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const RADII = [1000, 2000, 3000, 5000];
const RADAR = 340;
// Used for sample pins when location is unavailable (Chennai city centre).
const FALLBACK_CENTER: LatLng = { lat: 13.0827, lon: 80.2707 };

type Status = "idle" | "locating" | "loading" | "live" | "sample";

export function PharmacyFinder() {
  const toast = useToast();
  const [status, setStatus] = useState<Status>("idle");
  const [radius, setRadius] = useState(2000);
  const [center, setCenter] = useState<LatLng | null>(null);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function load(origin: LatLng, r: number) {
    setStatus("loading");
    try {
      const res = await fetch(OVERPASS_URL, {
        method: "POST",
        body: new URLSearchParams({ data: overpassQuery(origin, r) }),
      });
      if (!res.ok) throw new Error(`Map service answered ${res.status}`);
      const list = parseOverpass(await res.json(), origin);
      setPharmacies(list);
      setStatus("live");
      setNote(list.length ? null : `No pharmacies are mapped within ${formatDistance(r)}. Try a larger radius.`);
      setSelected(list[0]?.id ?? null);
    } catch {
      showSample(origin, "The live map service could not be reached, so these are SAMPLE pins, not real pharmacies.");
    }
  }

  function showSample(origin: LatLng, why: string) {
    const list = samplePharmacies(origin);
    setCenter(origin);
    setPharmacies(list);
    setSelected(list[0].id);
    setStatus("sample");
    setNote(why);
    toast({ tone: "info", title: "Showing sample data", body: why });
  }

  function locate(r = radius) {
    if (!("geolocation" in navigator)) {
      showSample(FALLBACK_CENTER, "This browser cannot share location, so these are SAMPLE pins.");
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const origin = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCenter(origin);
        load(origin, r);
      },
      () => showSample(FALLBACK_CENTER, "Location permission was not given, so these are SAMPLE pins."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function changeRadius(r: number) {
    setRadius(r);
    if (center && status === "live") load(center, r);
  }

  const busy = status === "locating" || status === "loading";
  const nearest = pharmacies[0];

  return (
    <div className="space-y-6">
      <section className="hero-mesh relative overflow-hidden rounded-[2rem] p-7 text-white shadow-2xl shadow-indigo-500/30">
        <div className="blob right-[-3rem] top-[-3rem] h-48 w-48 bg-pink-400" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <span className="glass-dark inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
              <span className={cn("h-2 w-2 rounded-full", status === "live" ? "pulse-dot bg-emerald-400" : status === "sample" ? "bg-amber-300" : "bg-white/60")} />
              {status === "live" ? "Live OpenStreetMap data" : status === "sample" ? "Sample data" : "Pharmacy finder"}
            </span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Nearby pharmacies</h1>
            <p className="mt-1 max-w-lg text-white/85">
              Find where to pick up medicines, how far it is and how long the walk takes.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {nearest && (
              <div className="glass-dark rounded-2xl px-4 py-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Nearest</p>
                <p className="font-bold">{formatEta(nearest.walkMin)}</p>
              </div>
            )}
            <div className="glass-dark rounded-2xl px-4 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Found</p>
              <p className="font-bold">{pharmacies.length}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => locate()} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          {status === "locating" ? "Finding you…" : status === "loading" ? "Searching…" : "Use my location"}
        </Button>
        <div className="flex gap-1 rounded-2xl bg-white/60 p-1 ring-1 ring-white/70 backdrop-blur" role="group" aria-label="Search radius">
          {RADII.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={radius === r}
              onClick={() => changeRadius(r)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-bold transition",
                radius === r ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-white"
              )}
            >
              {r / 1000} km
            </button>
          ))}
        </div>
      </div>

      {note && (
        <p role="status" className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-sm text-amber-900 backdrop-blur">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {note}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card className="flex items-center justify-center p-5">
          <Radar
            pharmacies={pharmacies}
            radius={radius}
            selected={selected}
            onSelect={setSelected}
            active={status === "live" || status === "sample"}
          />
        </Card>

        <Card className="p-3">
          {pharmacies.length === 0 ? (
            <div className="flex h-full min-h-60 flex-col items-center justify-center gap-2 p-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-indigo-500 text-white">
                <MapPin className="h-7 w-7" />
              </span>
              <p className="font-semibold text-slate-700">Tap “Use my location” to start</p>
              <p className="text-sm text-slate-500">Your location stays in your browser and is only sent to OpenStreetMap to search.</p>
            </div>
          ) : (
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto p-1">
              {pharmacies.map((p, i) => (
                <li key={p.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelected(p.id)}
                    onKeyDown={(e) => e.key === "Enter" && setSelected(p.id)}
                    className={cn(
                      "lift cursor-pointer rounded-2xl border p-3.5 transition",
                      selected === p.id ? "border-indigo-300 bg-indigo-50/80" : "border-white/70 bg-white/60 hover:bg-white/80"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white", i === 0 ? "bg-gradient-to-br from-emerald-400 to-teal-500" : "bg-gradient-to-br from-indigo-400 to-violet-500")}>
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-800">{p.name}</p>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-600">
                            <Footprints className="h-3.5 w-3.5" /> {formatEta(p.walkMin)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Navigation className="h-3.5 w-3.5" /> {formatDistance(p.distanceM)}
                          </span>
                          {p.openingHours && (
                            <span className={cn("inline-flex items-center gap-1", p.openingHours === "24/7" && "font-semibold text-emerald-600")}>
                              <Clock className="h-3.5 w-3.5" /> {p.openingHours === "24/7" ? "Open 24/7" : p.openingHours}
                            </span>
                          )}
                        </div>
                        {p.address && <p className="mt-1 truncate text-xs text-slate-500">{p.address}</p>}
                      </div>
                    </div>
                    {selected === p.id && status === "live" && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
                          <ExternalLink className="h-3.5 w-3.5" /> Directions
                        </a>
                        {p.phone && (
                          <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                            <Phone className="h-3.5 w-3.5" /> Call
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="text-xs text-slate-500">
        Pharmacy data © OpenStreetMap contributors. Walking time assumes 4.8 km/h in a straight line, so real
        routes take longer. Opening hours come from the map and may be out of date.
      </p>
    </div>
  );
}

function Radar({
  pharmacies,
  radius,
  selected,
  onSelect,
  active,
}: {
  pharmacies: Pharmacy[];
  radius: number;
  selected: string | null;
  onSelect: (id: string) => void;
  active: boolean;
}) {
  const c = RADAR / 2;
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox={`0 0 ${RADAR} ${RADAR}`} className="h-auto w-full max-w-[340px]" role="img" aria-label="Map of nearby pharmacies around you">
      <defs>
        <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0e7ff" />
          <stop offset="70%" stopColor="#c7d2fe" />
          <stop offset="100%" stopColor="#a5b4fc" />
        </radialGradient>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={c - 2} fill="url(#radar-bg)" stroke="#fff" strokeWidth="3" />
      {rings.map((f) => (
        <g key={f}>
          <circle cx={c} cy={c} r={(c - 14) * f} fill="none" stroke="#fff" strokeOpacity="0.8" strokeDasharray="3 5" />
          <text x={c + 4} y={c + (c - 14) * f - 4} fontSize="9" fill="#4338ca" fontWeight="600">
            {formatDistance(radius * f)}
          </text>
        </g>
      ))}
      <line x1={c} y1={8} x2={c} y2={RADAR - 8} stroke="#fff" strokeOpacity="0.6" />
      <line x1={8} y1={c} x2={RADAR - 8} y2={c} stroke="#fff" strokeOpacity="0.6" />
      <text x={c - 4} y={20} fontSize="10" fontWeight="700" fill="#4338ca">N</text>
      {active && (
        <g className="radar-sweep" style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}>
          <path d={`M ${c} ${c} L ${c} ${14} A ${c - 14} ${c - 14} 0 0 1 ${c + (c - 14) * Math.sin(Math.PI / 4)} ${c - (c - 14) * Math.cos(Math.PI / 4)} Z`} fill="url(#sweep)" />
        </g>
      )}
      {pharmacies.map((p, i) => {
        const { x, y } = radarPosition(p.distanceM, p.bearingDeg, radius, RADAR);
        const isSel = p.id === selected;
        return (
          <g key={p.id} onClick={() => onSelect(p.id)} className="cursor-pointer">
            <title>{`${p.name}: ${formatDistance(p.distanceM)}, ${formatEta(p.walkMin)}`}</title>
            {isSel && <circle cx={x} cy={y} r="14" fill="#ec4899" fillOpacity="0.25" />}
            <circle cx={x} cy={y} r={isSel ? 9 : 7} fill={i === 0 ? "#10b981" : isSel ? "#ec4899" : "#6366f1"} stroke="#fff" strokeWidth="2" />
            <text x={x} y={y + 3} textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">
              {i + 1}
            </text>
          </g>
        );
      })}
      <circle cx={c} cy={c} r="9" fill="#0ea5e9" stroke="#fff" strokeWidth="3" />
      <circle cx={c} cy={c} r="16" fill="none" stroke="#0ea5e9" strokeOpacity="0.4" strokeWidth="2" />
    </svg>
  );
}
