"use client";

import { useEffect, useState } from "react";
import { disciplines, slugify } from "@/lib/data";
import { loadCharacters } from "@/lib/storage";

// Registers the service worker (production only) and keeps it supplied with every URL the app
// needs offline: each discipline page and each saved character's sheet and edit page.
function urlsToCache() {
  const urls = disciplines.map((d) => `/disciplines/${slugify(d.name)}`);
  for (const c of loadCharacters()) urls.push(`/characters/${c.id}`, `/characters/${c.id}/edit`);
  return urls;
}

export default function PwaRegister() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Dev server on an address that once ran a production build: a leftover worker would keep serving the old
      // cached pages and scripts. Remove it and its caches, then reload once to load the live app.
      const wasControlled = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.getRegistrations().then(async (regs) => {
        await Promise.all(regs.map((r) => r.unregister()));
        for (const k of await caches.keys()) if (k.startsWith("palihan-")) await caches.delete(k);
        if (wasControlled) location.reload();
      });
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let registration: ServiceWorkerRegistration | undefined;
    const send = () => registration?.active?.postMessage({ type: "cache", urls: urlsToCache() });
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "cache-done") setReady(e.data.cached > 0);
    };
    // Re-send when characters change (debounced), so new characters are available offline too.
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(send, 800);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    window.addEventListener("gb-characters-changed", onChange);
    window.addEventListener("online", onChange); // back online: fetch whatever was created offline
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        registration = reg;
        send();
      })
      .catch(() => {});
    return () => {
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("message", onMessage);
      window.removeEventListener("gb-characters-changed", onChange);
      window.removeEventListener("online", onChange);
    };
  }, []);

  return ready ? (
    <p data-testid="offline-ready" className="no-print mt-1 text-green-800">
      ✓ Saved for offline use
    </p>
  ) : null;
}
