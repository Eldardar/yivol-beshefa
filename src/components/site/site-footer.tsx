import Link from "next/link";
import type { SiteContent } from "@/content/site";
import { appLink, sitePath } from "@/lib/hosts";
import { Arrow } from "./marks";

export function SiteFooter({ content }: { content: SiteContent }) {
  const { ui, nav } = content;
  const label = (href: string) => nav.find(item => item.href === href)?.label ?? "";
  return (
    <footer className="s-footer s-tone-deep">
      <div className="s-wrap">
        <div className="s-footer__cols">
          <div>
            <h2>{ui.footerColumns.explore}</h2>
            <ul>{nav.map(item => <li key={item.href}><Link href={sitePath(item.href)}>{item.label}</Link></li>)}</ul>
          </div>
          <div>
            <h2>{ui.footerColumns.join}</h2>
            <ul>
              <li><Link href={sitePath("/join")}>{ui.join}</Link></li>
              <li><Link href={sitePath("/communities")}>{label("/communities")}</Link></li>
              <li><Link href={sitePath("/experiences")}>{label("/experiences")}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{ui.footerColumns.talk}</h2>
            <ul>
              <li><Link href={sitePath("/contact")} className="s-link">{ui.contact} <Arrow size={16} /></Link></li>
              <li><Link href={`${sitePath("/farmers")}#inquiry`}>{label("/farmers")}</Link></li>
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
