"use client";

import { usePathname } from "next/navigation";

/**
 * The character id from the browser address (/characters/<id> or /characters/<id>/edit).
 * It reads the real URL rather than the server's route params so that one cached copy of the page
 * can serve any character while offline, including one that was created while offline.
 */
export function useCharacterId(): string | undefined {
  const path = usePathname();
  const m = path?.match(/^\/characters\/([^/]+)/);
  return m ? decodeURIComponent(m[1]) : undefined;
}
