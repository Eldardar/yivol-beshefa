"use client";
import { useEffect } from "react";
import { keepScrollForReload } from "./keep-scroll";

const CHECK_INTERVAL_MS = 60_000;

// A phone keeps the app open in the background for days. When it comes back to the foreground after a deploy,
// reload once so the user gets the new version before they try to save something against server code that changed.
export function VersionCheck() {
  useEffect(() => {
    const current = process.env.APP_DEPLOYMENT_ID;
    if (!current) return;
    let lastCheck = Date.now();
    let reloading = false;
    async function check() {
      if (reloading || document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { id } = (await res.json()) as { id?: string };
        if (id && id !== current) { reloading = true; keepScrollForReload(); window.location.reload(); }
      } catch { /* offline or redirected: try again next time */ }
    }
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) { lastCheck = 0; void check(); } };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return null;
}
