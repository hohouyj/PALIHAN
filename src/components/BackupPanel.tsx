"use client";

import { useRef, useState } from "react";
import { exportBackup, importCharacters, loadCharacters, parseBackup } from "@/lib/storage";

// JSON backup / restore. Everything stays in the browser; files are downloaded and
// read locally (no network).
export default function BackupPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function download() {
    const chars = loadCharacters();
    if (chars.length === 0) {
      setMsg({ ok: false, text: "There are no characters to export." });
      return;
    }
    const blob = new Blob([exportBackup(chars)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gubat-banwa-characters-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg({ ok: true, text: `Exported ${chars.length} character${chars.length === 1 ? "" : "s"}.` });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const incoming = parseBackup(await file.text());
      if (
        mode === "replace" &&
        !confirm(`Replace ALL characters in this browser with the ${incoming.length} in this file? This cannot be undone.`)
      ) {
        return;
      }
      const r = importCharacters(incoming, mode);
      setMsg({
        ok: true,
        text:
          mode === "replace"
            ? `Replaced everything with ${r.added} character${r.added === 1 ? "" : "s"}.`
            : `Imported: ${r.added} added, ${r.updated} updated, ${r.skipped} skipped (this browser already had a newer copy).`,
      });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Import failed." });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <section className="sheet-box space-y-3 p-4" aria-labelledby="backup-h">
      <h2 id="backup-h" className="font-display text-lg font-bold text-maroon">
        Backup
      </h2>
      <p className="text-sm text-ink/70">
        Characters live only in this browser. Clearing site data erases them, so export a backup file now and then.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={download}>
          Export all (JSON)
        </button>
        <label className="text-sm">
          Import mode:{" "}
          <select className="field-input inline-block w-auto" value={mode} onChange={(e) => setMode(e.target.value as "merge" | "replace")}>
            <option value="merge">Merge (keep the newer copy)</option>
            <option value="replace">Replace everything</option>
          </select>
        </label>
        <label className="btn-outline cursor-pointer">
          Import file…
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
      </div>
      {msg && (
        <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-green-800" : "text-red-700"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
