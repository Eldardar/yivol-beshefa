import type { ReactNode } from "react";
import type { Photo } from "@/content/site";
import { SitePhoto } from "./photo";

type Props = { eyebrow: string; title: string; lede?: string; photo?: Photo; tone?: "forest" | "cream" | "sand"; children?: ReactNode };

/** Opening of a secondary page: oversized editorial title, lede, optional photograph bleeding to the edge. */
export function PageHead({ eyebrow, title, lede, photo, tone, children }: Props) {
  return (
    <header className={`s-pagehead ${tone ? `s-tone-${tone}` : ""}`}>
      <div className="s-wrap s-pagehead__grid">
        <div style={{ display: "grid", gap: "1.5rem" }}>
          <p className="s-eyebrow">{eyebrow}</p>
          <h1 className="s-h1 s-hero__line">{title}</h1>
        </div>
        <div style={{ display: "grid", gap: "1.5rem" }} className="s-hero__fade">
          {lede && <p className="s-lede">{lede}</p>}
          {children}
        </div>
      </div>
      {photo && (
        <div className="s-wrap" style={{ marginBlockStart: "clamp(2.5rem, 6vw, 4.5rem)" }}>
          <SitePhoto photo={photo} ratio="21 / 9" sizes="100vw" priority className="s-parallax" />
        </div>
      )}
    </header>
  );
}
