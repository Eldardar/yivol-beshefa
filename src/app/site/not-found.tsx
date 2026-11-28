import Link from "next/link";
import { Arrow } from "@/components/site/marks";
import { sitePath } from "@/lib/hosts";

export default function SiteNotFound() {
  return (
    <section className="s-section" style={{ minBlockSize: "60vh", display: "grid", alignItems: "center" }}>
      <div className="s-wrap" style={{ display: "grid", gap: "1.5rem" }}>
        <p className="s-eyebrow">404</p>
        <h1 className="s-h1">השביל הזה עוד לא נסלל.</h1>
        <p className="s-lede">העמוד שחיפשתם לא נמצא. אולי הוא עדיין גדל.</p>
        <Link href={sitePath("/")} className="s-btn s-btn--dark" style={{ justifySelf: "start" }}>לעמוד הבית <Arrow /></Link>
      </div>
    </section>
  );
}
