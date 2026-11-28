"use client";
import Link from "next/link";
import { useState } from "react";
import type { Region, RegionKey } from "@/content/site";
import { Arrow } from "./marks";

export type MapCommunity = { slug: string; name: string; href: string; tagline: string; region?: RegionKey; coordinates?: { lat: number; lng: number }; placeholder: boolean };

type Props = {
  communities: MapCommunity[];
  regions: Region[];
  labels: { empty: string; todo: string; noRegion: string; open: string };
};

// Map frame: an abstract north-to-south strip. Latitude maps to height, longitude to width.
// It deliberately draws no borders; only latitude bands and the communities that have real coordinates.
const W = 360, H = 720, NORTH = 33.35, SOUTH = 29.5, WEST = 34.2, EAST = 35.75;
const y = (lat: number) => ((NORTH - lat) / (NORTH - SOUTH)) * H;
// East is on the right, as on any map, regardless of reading direction.
const x = (lng: number) => 40 + ((lng - WEST) / (EAST - WEST)) * (W - 80);

function pinPosition(community: MapCommunity, regions: Region[]): { cx: number; cy: number } | undefined {
  if (community.coordinates) return { cx: x(community.coordinates.lng), cy: y(community.coordinates.lat) };
  const region = regions.find(r => r.key === community.region);
  return region ? { cx: W / 2, cy: y((region.lat[0] + region.lat[1]) / 2) } : undefined;
}

export function CommunityMap({ communities, regions, labels }: Props) {
  const placed = communities.map(c => ({ c, pos: pinPosition(c, regions) }));
  const pinned = placed.filter(p => p.pos);
  const [selected, setSelected] = useState<string | undefined>(pinned[0]?.c.slug);
  const active = communities.find(c => c.slug === selected);

  return (
    <div className="s-map">
      <div className="s-map__canvas">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="מפת הקהילות">
          {/* Contour texture */}
          <g fill="none" stroke="#5b3f2a" strokeOpacity="0.12">
            {Array.from({ length: 9 }, (_, i) => (
              <path key={i} d={`M${-20 + i * 6} ${80 + i * 70} C ${90 + i * 4} ${40 + i * 72}, ${210 - i * 3} ${140 + i * 70}, ${380} ${70 + i * 74}`} />
            ))}
          </g>
          {regions.map((region, index) => {
            const top = y(region.lat[0]), bottom = y(region.lat[1]);
            return (
              <g key={region.key} className="s-map__band">
                {index % 2 === 0 && <rect x="0" y={top} width={W} height={bottom - top} fill="#5b3f2a" fillOpacity="0.04" />}
                <line x1="0" x2={W} y1={bottom} y2={bottom} stroke="#191a14" strokeOpacity="0.12" strokeDasharray="2 5" />
                <text x={W - 14} y={top + 20} textAnchor="end" direction="rtl">{region.name}</text>
              </g>
            );
          })}
          {/* North marker */}
          <g transform="translate(26 30)" aria-hidden="true">
            <path d="M0 -14 L7 8 L0 3 L-7 8 Z" fill="#1f3a2d" />
            <text y="24" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f3a2d">צפון</text>
          </g>
          {pinned.map(({ c, pos }) => (
            <g
              key={c.slug}
              className="s-map__pin"
              role="button"
              tabIndex={0}
              aria-pressed={selected === c.slug}
              aria-label={c.name}
              transform={`translate(${pos!.cx} ${pos!.cy})`}
              onClick={() => setSelected(c.slug)}
              onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(c.slug); } }}
            >
              <circle className="s-map__ring" r="16" fill="transparent" stroke="transparent" />
              <circle className="s-map__dot" r={selected === c.slug ? 9 : 7} />
            </g>
          ))}
        </svg>
        {pinned.length === 0 && (
          <div style={{ position: "absolute", insetInline: "1.25rem", insetBlockEnd: "1.25rem", display: "grid", gap: "0.6rem", justifyItems: "start" }}>
            <p style={{ fontFamily: "var(--s-font-display)", fontWeight: 700, fontSize: "1.25rem", lineHeight: 1.3, background: "rgba(250,247,236,0.88)", padding: "0.6rem 0.9rem", borderRadius: 4 }}>{labels.empty}</p>
            <span className="s-todo">{labels.todo}</span>
          </div>
        )}
      </div>

      <div className="s-map__panel">
        {active && pinned.length > 0 && (
          <div aria-live="polite" style={{ display: "grid", gap: "0.75rem" }}>
            <h3 className="s-h3">{active.name}</h3>
            <p className="s-body">{active.tagline}</p>
            <Link href={active.href} className="s-link">{labels.open} <Arrow /></Link>
          </div>
        )}
        <ul className="s-map__list">
          {placed.map(({ c, pos }) => (
            <li key={c.slug}>
              {pos ? (
                <button type="button" aria-pressed={selected === c.slug} onClick={() => setSelected(c.slug)}>
                  {c.name} <span>{regions.find(r => r.key === c.region)?.name ?? ""}</span>
                </button>
              ) : (
                <Link href={c.href} className="s-map__list-link" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", paddingBlock: "1rem", borderBlockEnd: "1px solid var(--s-line)", fontFamily: "var(--s-font-display)", fontWeight: 700, fontSize: "1.375rem" }}>
                  {c.name} <span style={{ fontFamily: "var(--s-font-body)", fontSize: "0.875rem", fontWeight: 500, color: "var(--s-fg-muted)" }}>{labels.noRegion}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
