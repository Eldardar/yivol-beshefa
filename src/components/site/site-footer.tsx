import Link from "next/link";
import type { SiteContent } from "@/content/site";
import { appLink, sitePath } from "@/lib/hosts";
import { Arrow } from "./marks";

export function SiteFooter({ content }: { content: SiteContent }) {
  const { ui, nav } = content;
  return (
    <footer className="s-footer s-tone-deep">
      <div className="s-wrap">
        <p className="s-footer__big">{ui.footerStatement}</p>
        <div className="s-footer__cols">
          <div>
            <h2>{ui.footerColumns.explore}</h2>
            <ul>{nav.map(item => <li key={item.href}><Link href={sitePath(item.href)}>{item.label}</Link></li>)}</ul>
          </div>
          <div>
            <h2>{ui.footerColumns.join}</h2>
            <ul>
              <li><Link href={sitePath("/join")}>{ui.join}</Link></li>
              <li><Link href={sitePath("/communities")}>{nav[1]!.label}</Link></li>
              <li><Link href={sitePath("/experiences")}>{nav[4]!.label}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{ui.footerColumns.talk}</h2>
            <ul>
              <li><Link href={sitePath("/contact")} className="s-link">{ui.contact} <Arrow size={16} /></Link></li>
              <li><Link href={`${sitePath("/farmers")}#inquiry`}>{nav[2]!.label}</Link></li>
            </ul>
          </div>
        </div>
        <div className="s-footer__base">
          <span>© {new Date().getFullYear()} {ui.footerNote}</span>
          <a href={appLink("/login")}>{ui.staffLogin}</a>
        </div>
      </div>
    </footer>
  );
}
