"use client";
import { useEffect } from "react";

// Saves refresh the page in place (see use-action.ts), but after a deploy the open tab is on an old build:
// router.refresh() then falls back to a full page load, and <VersionCheck> reloads on focus (which a native
// <select> popup triggers). Either way the page would land back at the top. We note the scroll position
// just before, and <KeepScroll> (mounted once per page load in the root layout) puts it back.

const KEY = "yivol:keep-scroll";
const MAX_AGE_MS = 15_000;

type Kept = { path: string; y: number; at: number };

/** Remember where the user is on this page, in case the next step turns into a full page load. */
export function keepScrollForReload() {
  try {
    const kept: Kept = { path: window.location.pathname, y: window.scrollY, at: Date.now() };
    sessionStorage.setItem(KEY, JSON.stringify(kept));
  } catch { /* storage unavailable: the page just starts at the top */ }
}

export function KeepScroll() {
  useEffect(() => {
    let kept: Kept | null = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Kept | null;
      sessionStorage.removeItem(KEY);
    } catch { return; }
    if (!kept || kept.path !== window.location.pathname || Date.now() - kept.at > MAX_AGE_MS) return;
    window.scrollTo(0, kept.y);
  }, []);
  return null;
}
