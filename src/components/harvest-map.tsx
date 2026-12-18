"use client";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

export type MapField = {
  id: number; name: string; fruit_type: string; fruit_subtype: string; size: number | null;
  location: string; latitude: number | null; longitude: number | null; farm_id: number; farm_name: string;
};
type Located = MapField & { latitude: number; longitude: number };

// Israel, from the Golan to Eilat, for when no field has coordinates yet
const ISRAEL_BOUNDS: [[number, number], [number, number]] = [[29.45, 34.2], [33.35, 35.9]];
const ALL = "";

const isLocated = (f: MapField): f is Located => f.latitude !== null && f.longitude !== null;
const fruitLabel = (f: MapField) => [f.fruit_type, f.fruit_subtype].filter(Boolean).join(" · ");
const navigationUrl = (f: Located) =>
  /^https?:\/\//i.test(f.location.trim()) ? f.location.trim() : `https://www.google.com/maps?q=${f.latitude},${f.longitude}`;

// Built from DOM nodes so field and farm names are never parsed as HTML.
function popupContent(f: Located): HTMLElement {
  const root = document.createElement("div");
  root.className = "harvest-map-popup";
  root.dir = "rtl";
  const add = (tag: string, text: string, className?: string) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    root.append(el);
    return el;
  };
  add("strong", f.name);
  add("span", f.farm_name, "muted");
  const fruit = fruitLabel(f);
  if (fruit) add("span", fruit);
  if (f.size !== null) add("span", `${f.size} דונם`);
  const link = add("a", "ניווט לשטח") as HTMLAnchorElement;
  link.href = navigationUrl(f);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return root;
}

export function HarvestMap({ fields }: { fields: MapField[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef(new Map<number, CircleMarker>());
  const [fruit, setFruit] = useState(ALL);
  const [selected, setSelected] = useState<number | null>(null);
  const [leaflet, setLeaflet] = useState<typeof import("leaflet") | null>(null);

  const fruitTypes = useMemo(() => [...new Set(fields.map(f => f.fruit_type).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [fields]);
  const visible = useMemo(() => fields.filter(f => fruit === ALL || f.fruit_type === fruit), [fields, fruit]);
  const located = useMemo(() => visible.filter(isLocated), [visible]);
  const missing = useMemo(() => visible.filter(f => !isLocated(f)), [visible]);

  // Leaflet touches window, so it loads only in the browser
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then(L => {
      if (cancelled || !containerRef.current) return;
      const map = L.map(containerRef.current);
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      }).addTo(map);
      mapRef.current = map;
      setLeaflet(L);
    });
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const L = leaflet;
    if (!map || !L) return;
    const markers = markersRef.current;
    markers.forEach(m => m.remove());
    markers.clear();
    for (const f of located) {
      const marker = L.circleMarker([f.latitude, f.longitude], {
        radius: 8, weight: 2, color: "#faf7ec", fillColor: "#2e5b3e", fillOpacity: 0.95,
      })
        .bindPopup(() => popupContent(f), { closeButton: true })
        .bindTooltip(f.name, { direction: "top", offset: [0, -8] })
        .on("click", () => setSelected(f.id))
        .addTo(map);
      markers.set(f.id, marker);
    }

    if (located.length) map.fitBounds(L.latLngBounds(located.map(f => [f.latitude, f.longitude] as [number, number])), { padding: [40, 40], maxZoom: 13 });
    else map.fitBounds(ISRAEL_BOUNDS);
  }, [leaflet, located]);

  function focus(f: Located) {
    setSelected(f.id);
    const map = mapRef.current;
    const marker = markersRef.current.get(f.id);
    if (!map || !marker) return;
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 13), { duration: 0.6 });
    marker.openPopup();
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="harvest-map-layout">
      <section className="card harvest-map-card">
        <div className="harvest-map-toolbar">
          <p className="muted">{located.length} שטחים על המפה{missing.length ? ` · ${missing.length} ללא מיקום` : ""}</p>
          {fruitTypes.length > 1 && (
            <label className="harvest-map-filter">סוג פרי
              <select className="input" value={fruit} onChange={e => setFruit(e.target.value)}>
                <option value={ALL}>הכל</option>
                {fruitTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          )}
        </div>
        <div ref={containerRef} className="harvest-map" role="region" aria-label="מפת שטחי הקטיף" />
      </section>

      <aside className="card harvest-map-list">
        <h2>שטחים</h2>
        {located.length === 0 && <p className="muted">אין עדיין שטחים עם מיקום. הוסיפו קישור גוגל מפות לשטח בעמוד <Link href="/admin/resources">חקלאים</Link>.</p>}
        <ul>
          {located.map(f => (
            <li key={f.id}>
              <button type="button" aria-pressed={selected === f.id} onClick={() => focus(f)}>
                <strong>{f.name}</strong>
                <span className="muted">{[f.farm_name, fruitLabel(f)].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <>
            <h3>ללא מיקום</h3>
            <ul className="harvest-map-missing">
              {missing.map(f => <li key={f.id}>{f.name} <span className="muted">· {f.farm_name}</span></li>)}
            </ul>
            <p className="muted"><Link href="/admin/resources">להוספת מיקום בעמוד חקלאים</Link></p>
          </>
        )}
      </aside>
    </div>
  );
}
