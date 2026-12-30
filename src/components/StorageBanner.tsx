"use client";

import { useEffect, useState } from "react";

// Shown when a save to localStorage fails (storage full or blocked), so changes are never lost silently.
export default function StorageBanner() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const on = () => setMsg("Your last change could not be saved: this browser's storage is full or blocked. Export a backup and free some space (large portraits take the most).");
    window.addEventListener("gb-storage-error", on);
    return () => window.removeEventListener("gb-storage-error", on);
  }, []);
  if (!msg) return null;
  return (
    <div role="alert" data-testid="storage-banner" className="no-print fixed inset-x-0 bottom-0 z-50 flex items-start justify-between gap-3 bg-red-800 p-3 text-sm text-white">
      <span>{msg}</span>
      <button type="button" className="underline" onClick={() => setMsg("")}>Dismiss</button>
    </div>
  );
}
