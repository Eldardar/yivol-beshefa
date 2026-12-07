import type { Metadata } from "next";
import { PageHead } from "@/components/site/page-head";
import { siteContent } from "@/content/site";

const c = siteContent("he");
const p = c.communitiesPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/communities" } };

export default function CommunitiesPage() {
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} photo={{ src: "/site/communities-hero.webp", alt: "עובדי אדמה על סולמות קטיף בין שורות המטע בשקיעה", brief: "צוות הקהילה בשטח בתחילת יום עבודה, צילום רחב עם הנוף", tone: "forest" }} />

      <section className="s-section s-section--tight" aria-labelledby="inside">
        <div className="s-wrap">
          <p id="inside" className="s-eyebrow" style={{ marginBlockEnd: "2rem" }}>{p.inside.eyebrow}</p>
          <ol className="s-numbered">
            {p.inside.items.map((item, i) => <li key={item.title} className="s-reveal"><span className="s-index">0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></li>)}
          </ol>
        </div>
      </section>
    </>
  );
}
