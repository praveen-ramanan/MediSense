"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";
import { formatDistance, type LatLng, type Pharmacy } from "@/lib/geo";

const TILE_URL = process.env.NEXT_PUBLIC_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

type Props = {
  center: LatLng;
  radius: number;
  pharmacies: Pharmacy[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Tap on an empty spot: search there instead. */
  onPick: (point: LatLng) => void;
};

/** A real street map. Leaflet needs `window`, so it is loaded in the browser only. */
export default function PharmacyMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup } | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  function draw() {
    if (!map.current) return;
    const { L, layer } = map.current;
    const { center, radius, pharmacies, selected } = latest.current;
    layer.clearLayers();
    L.circle([center.lat, center.lon], { radius, color: "#6366f1", weight: 1, fillOpacity: 0.06, interactive: false }).addTo(layer);
    L.circleMarker([center.lat, center.lon], { radius: 8, color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }).bindTooltip("Search centre").addTo(layer);
    pharmacies.forEach((p, i) => {
      const color = p.id === selected ? "#db2777" : i === 0 ? "#047857" : "#4f46e5";
      const icon = L.divIcon({
        className: "",
        iconSize: [30, 30],
        html: `<span class="map-pin" style="background:${color}">${i + 1}</span>`,
      });
      const tip = document.createElement("span"); // names come from the public map, so never as HTML
      tip.textContent = `${p.name} · ${formatDistance(p.distanceM)}`;
      L.marker([p.lat, p.lon], { icon, title: p.name, alt: p.name, zIndexOffset: p.id === selected ? 1000 : 0 })
        .bindTooltip(tip)
        .on("click", () => latest.current.onSelect(p.id))
        .addTo(layer);
    });
  }

  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((module) => {
      if (cancelled || !box.current) return;
      const L = module.default ?? module;
      const instance = L.map(box.current, { scrollWheelZoom: false });
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(instance);
      instance.on("click", (e) => latest.current.onPick({ lat: e.latlng.lat, lon: e.latlng.wrap().lng }));
      map.current = { L, map: instance, layer: L.layerGroup().addTo(instance) };
      fit();
      draw();
    });
    return () => {
      cancelled = true;
      map.current?.map.remove();
      map.current = null;
    };
  }, []);

  function fit() {
    if (!map.current) return;
    const { center, radius } = latest.current;
    map.current.map.fitBounds(map.current.L.latLng(center.lat, center.lon).toBounds(radius * 2));
  }

  const { center, radius, pharmacies, selected } = props;
  useEffect(fit, [center.lat, center.lon, radius]);
  useEffect(draw, [center.lat, center.lon, radius, pharmacies, selected]);
  useEffect(() => {
    const p = pharmacies.find((x) => x.id === selected);
    if (p && map.current) map.current.map.panInside([p.lat, p.lon], { padding: [50, 50] });
  }, [pharmacies, selected]);

  return <div ref={box} role="application" aria-label="Map of pharmacies" className="z-0 h-[28rem] w-full rounded-2xl" />;
}
