"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MenuIcon, XIcon } from "@/components/icons";
import type { NavItem } from "@/content/site";

type Props = {
  brand: string;
  homeHref: string;
  nav: NavItem[];
  join: NavItem;
  contact: NavItem;
  staffLogin: NavItem;
  labels: { menu: string; closeMenu: string; skip: string };
};

export function SiteHeader({ brand, homeHref, nav, join, contact, staffLogin, labels }: Props) {
  const pathname = usePathname();
  // The menu is open only on the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const overHero = pathname === homeHref;
  const isCurrent = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menuRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpenOn(null); buttonRef.current?.focus(); return; }
      if (event.key !== "Tab" || !menuRef.current) return;
      // Keep focus inside the open menu.
      const focusable = [...menuRef.current.querySelectorAll<HTMLElement>("a,button")];
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <>
      <a className="s-skip" href="#content">{labels.skip}</a>
      <header className="s-header" data-over-hero={overHero} data-scrolled={scrolled}>
        <div className="s-wrap s-header__bar">
          <Link href={homeHref} className="s-brand" aria-label={brand}>
            <Image src="/logo.png" alt="" width={38} height={38} priority />
            <span>{brand}</span>
          </Link>
          <nav className="s-nav" aria-label="ראשי">
            <ul>
              {nav.map(item => <li key={item.href}><Link href={item.href} aria-current={isCurrent(item.href)}>{item.label}</Link></li>)}
            </ul>
          </nav>
          <div className="s-header__actions">
            <Link href={join.href} className="s-btn s-btn--primary s-header__cta" data-wa-topic="work">{join.label}</Link>
            <button ref={buttonRef} type="button" className="s-menu-btn" aria-expanded={open} aria-controls="s-menu" onClick={() => setOpen(true)}>
              <MenuIcon size={18} /> {labels.menu}
            </button>
          </div>
        </div>
      </header>
      <div id="s-menu" ref={menuRef} className="s-menu" hidden={!open} role="dialog" aria-modal="true" aria-label={labels.menu}>
        <div className="s-wrap s-header__bar">
          <Link href={homeHref} className="s-brand"><Image src="/logo.png" alt="" width={38} height={38} /><span>{brand}</span></Link>
          <button type="button" className="s-menu-btn" onClick={() => { setOpen(false); buttonRef.current?.focus(); }}>
            <XIcon size={18} /> {labels.closeMenu}
          </button>
        </div>
        <nav className="s-wrap" aria-label="ראשי" style={{ flex: 1, display: "grid", alignContent: "center", paddingBlock: "2rem" }}>
          <ol className="s-menu__list">
            {[...nav, join, contact].map((item, index) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={isCurrent(item.href)} {...(item === join ? { "data-wa-topic": "work", onClick: () => setOpen(false) } : {})}>
                  <span className="s-index">{String(index + 1).padStart(2, "0")}</span>{item.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <div className="s-wrap" style={{ paddingBlock: "1.5rem", borderBlockStart: "1px solid var(--s-line-on-dark)", fontSize: "0.9375rem" }}>
          <a href={staffLogin.href}>{staffLogin.label}</a>
        </div>
      </div>
    </>
  );
}
