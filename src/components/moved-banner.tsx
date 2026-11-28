"use client";
import { useState } from "react";
import Link from "next/link";
import { XIcon } from "./icons";
import { MOVED_COOKIE } from "@/lib/domain-move";

// Shown on the new domain to people who arrived from the old one (by bookmark, old home-screen icon or old notification).
// The browser can't move a home-screen app or a push subscription between domains, so they have to re-add those once.
export function MovedBanner({ host, showPushLink }: { host: string; showPushLink: boolean }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  function dismiss() {
    document.cookie = `${MOVED_COOKIE}=; Max-Age=0; Path=/`;
    setOpen(false);
  }
  return (
    <div className="alert alert-warn alert-dismissible" role="status">
      <span>
        <strong>האפליקציה עברה לכתובת חדשה{host ? `: ${host}` : ""}.</strong>{" "}
        אם הוספתם אותה למסך הבית, מחקו את הסמל הישן והוסיפו אותה מחדש מהכתובת הזו (בדפדפן: שיתוף ← הוספה למסך הבית).
        {showPushLink && <> לאחר מכן הפעילו מחדש את <Link href="/notifications">התראות הדחיפה</Link>.</>}
      </span>
      <button type="button" className="alert-close" aria-label="סגירת ההודעה" onClick={dismiss}><XIcon size={18} /></button>
    </div>
  );
}
