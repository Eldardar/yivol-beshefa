"use client";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

export type MapField = {
  id: number; name: string; fruit_type: string; fruit_subtype: string; size: number | null;
  location: string; latitude: number | null; longitude: number | null; farm_id: number; farm_name: string;
};
export type MapVillage = { id: number; name: string; description: string; location: string; latitude: number | null; longitude: number | null };

type Kind = "field" | "village";
type Place = {
  key: string; kind: Kind; name: string; subtitle: string; details: string[]; fruitType: string;
  location: string; latitude: number | null; longitude: number | null;
};
type Located = Place & { latitude: number; longitude: number };

// Esri's CDN-served street map: no key needed, and much quicker on first view than the volunteer-run OpenStreetMap servers
const TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const ATTRIBUTION = 'Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a>';

const KINDS: Record<Kind, { label: string; color: string; navigate: string; empty: string; editHref: string; editLabel: string }> = {
  field: { label: "שטחים", color: "#2e5b3e", navigate: "ניווט לשטח", empty: "אין שטחים עם מיקום", editHref: "/admin/resources", editLabel: "חקלאים" },
  village: { label: "כפרים", color: "#a74d38", navigate: "ניווט לכפר", empty: "אין כפרים עם מיקום", editHref: "/admin/villages", editLabel: "כפרים" },
};

// Israel, from the Golan to Eilat, for when nothing has coordinates yet
const ISRAEL_BOUNDS: [[number, number], [number, number]] = [[29.45, 34.2], [33.35, 35.9]];
const ALL = "";

// Start fetching Leaflet as soon as this module runs in the browser, not after the first render
const leafletModule = typeof window === "undefined" ? null : import("leaflet");

const isLocated = (p: Place): p is Located => p.latitude !== null && p.longitude !== null;
const navigationUrl = (p: Located) =>
  /^https?:\/\//i.test(p.location.trim()) ? p.location.trim() : `https://www.google.com/maps?q=${p.latitude},${p.longitude}`;

function toPlaces(fields: MapField[], villages: MapVillage[]): Place[] {
  return [
    ...fields.map((f): Place => ({
      key: `field-${f.id}`, kind: "field", name: f.name, subtitle: f.farm_name, fruitType: f.fruit_type,
      details: [[f.fruit_type, f.fruit_subtype].filter(Boolean).join(" · "), f.size !== null ? `${f.size} דונם` : ""].filter(Boolean),
      location: f.location, latitude: f.latitude, longitude: f.longitude,
    })),
    ...villages.map((v): Place => ({
      key: `village-${v.id}`, kind: "village", name: v.name, subtitle: "כפר", fruitType: "",
      details: [v.location && !/^https?:\/\//i.test(v.location.trim()) ? v.location : ""].filter(Boolean),
      location: v.location, latitude: v.latitude, longitude: v.longitude,
    })),
  ];
}

// Built from DOM nodes so names are never parsed as HTML.
function popupContent(p: Located): HTMLElement {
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
  add("strong", p.name);
  add("span", p.subtitle, "muted");
  for (const line of p.details) add("span", line);
  const link = add("a", KINDS[p.kind].navigate) as HTMLAnchorElement;
  link.href = navigationUrl(p);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return root;
}

export function HarvestMap({ fields, villages }: { fields: MapField[]; villages: MapVillage[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef(new Map<string, CircleMarker>());
  const [fruit, setFruit] = useState(ALL);
  const [shown, setShown] = useState<Record<Kind, boolean>>({ field: true, village: true });
  const [selected, setSelected] = useState<string | null>(null);
  const [leaflet, setLeaflet] = useState<typeof import("leaflet") | null>(null);

  const places = useMemo(() => toPlaces(fields, villages), [fields, villages]);
  const fruitTypes = useMemo(() => [...new Set(fields.map(f => f.fruit_type).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he")), [fields]);
  const visible = useMemo(
    () => places.filter(p => shown[p.kind] && (p.kind !== "field" || fruit === ALL || p.fruitType === fruit)),
    [places, shown, fruit],
  );
  const located = useMemo(() => visible.filter(isLocated), [visible]);
  const missing = useMemo(() => visible.filter(p => !isLocated(p)), [visible]);
  const count = (kind: Kind) => located.filter(p => p.kind === kind).length;

  // Leaflet touches window, so it loads only in the browser
  useEffect(() => {
    let cancelled = false;
    void leafletModule?.then(L => {
      if (cancelled || !containerRef.current) return;
      const map = L.map(containerRef.current, { fadeAnimation: false });
      map.attributionControl.setPrefix(false);
      L.tileLayer(TILE_URL, { maxZoom: 19, keepBuffer: 4, attribution: ATTRIBUTION }).addTo(map);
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
    for (const p of located) {
      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: p.kind === "village" ? 9 : 8, weight: 2, color: "#faf7ec", fillColor: KINDS[p.kind].color, fillOpacity: 0.95,
      })
        .bindPopup(() => popupContent(p), { closeButton: true })
        .bindTooltip(p.name, { direction: "top", offset: [0, -8] })
        .on("click", () => setSelected(p.key))
        .addTo(map);
      markers.set(p.key, marker);
    }

    if (located.length) map.fitBounds(L.latLngBounds(located.map(p => [p.latitude, p.longitude] as [number, number])), { padding: [40, 40], maxZoom: 13 });
    else map.fitBounds(ISRAEL_BOUNDS);
  }, [leaflet, located]);

  function focus(p: Located) {
    setSelected(p.key);
    const map = mapRef.current;
    const marker = markersRef.current.get(p.key);
    if (!map || !marker) return;
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 13), { duration: 0.6 });
    marker.openPopup();
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="harvest-map-layout">
      <section className="card harvest-map-card">
        <div className="harvest-map-toolbar">
          <div className="harvest-map-legend" role="group" aria-label="מה להציג במפה">
            {(Object.keys(KINDS) as Kind[]).map(kind => (
              <label key={kind}>
                <input type="checkbox" checked={shown[kind]} onChange={e => setShown(s => ({ ...s, [kind]: e.target.checked }))} />
                <span className="harvest-map-swatch" style={{ background: KINDS[kind].color }} aria-hidden="true" />
                {KINDS[kind].label} <span className="muted">({count(kind)})</span>
              </label>
            ))}
          </div>
          {fruitTypes.length > 1 && shown.field && (
            <label className="harvest-map-filter">סוג פרי
              <select className="input" value={fruit} onChange={e => setFruit(e.target.value)}>
                <option value={ALL}>הכל</option>
                {fruitTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          )}
        </div>
        <div ref={containerRef} className="harvest-map" role="region" aria-label="מפת שטחי הקטיף והכפרים" />
      </section>

      <aside className="card harvest-map-list">
        {(Object.keys(KINDS) as Kind[]).filter(kind => shown[kind]).map(kind => {
          const items = located.filter(p => p.kind === kind);
          return (
            <section key={kind} className="harvest-map-list-section">
              <h2><span className="harvest-map-swatch" style={{ background: KINDS[kind].color }} aria-hidden="true" />{KINDS[kind].label}</h2>
              {items.length === 0 && <p className="muted">{KINDS[kind].empty}. מוסיפים קישור גוגל מפות או קואורדינטות בעמוד <Link href={KINDS[kind].editHref}>{KINDS[kind].editLabel}</Link>.</p>}
              <ul>
                {items.map(p => (
                  <li key={p.key}>
                    <button type="button" aria-pressed={selected === p.key} onClick={() => focus(p)}>
                      <strong>{p.name}</strong>
                      <span className="muted">{(kind === "field" ? [p.subtitle, p.details[0] ?? ""] : p.details).filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {missing.length > 0 && (
          <section className="harvest-map-list-section">
            <h3>ללא מיקום</h3>
            <ul className="harvest-map-missing">
              {missing.map(p => (
                <li key={p.key}>
                  <Link href={KINDS[p.kind].editHref}>{p.name}</Link> <span className="muted">· {p.kind === "field" ? p.subtitle : "כפר"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
