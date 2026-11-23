"use client";

import { useEffect } from "react";

/** Sends one anonymous page-view event. Respects Do Not Track / GPC on the client too. */
export function ViewBeacon({ username, projectSlug }: { username: string; projectSlug?: string }) {
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    const body = JSON.stringify({ username, projectSlug, referrer: document.referrer || undefined });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/analytics/track", blob)) {
      void fetch("/api/analytics/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  }, [username, projectSlug]);
  return null;
}
