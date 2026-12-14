import { useEffect, useMemo, useState } from "react";

import { desktop } from "@/lib/desktop";
import { LatestRequest } from "@/lib/latest-request";
import { saveStore } from "@/lib/qsp-save-store";
import type { DesktopSaveLocation } from "@/shared/desktop";

export function useSaveLocation(gamePath?: string) {
  const [lookup] = useState(() => new LatestRequest());
  const [location, setLocation] = useState<DesktopSaveLocation | null | undefined>(
    desktop && gamePath ? undefined : null,
  );
  const [error, setError] = useState("");
  const store = useMemo(
    () => (location === undefined ? undefined : saveStore(location)),
    [location],
  );

  useEffect(() => {
    if (!desktop || !gamePath) return;
    const current = lookup.start();
    void desktop.getSaveLocation(gamePath).then(
      (selected) => {
        if (current()) setLocation(selected);
      },
      () => {
        if (current())
          setError("Could not determine the active save location. Choose a folder to continue.");
      },
    );
    return () => lookup.cancel();
  }, [gamePath, lookup]);

  function applySelection(selected: DesktopSaveLocation | null) {
    // A cancelled picker leaves the initial lookup in charge of the location.
    if (!selected) return;
    lookup.cancel();
    setLocation(selected);
    setError("");
  }

  async function chooseFolder() {
    if (!desktop || !gamePath) return;
    applySelection(await desktop.pickSaveFolder(gamePath));
  }

  async function useAppStorage() {
    if (!desktop || !gamePath) return;
    applySelection(await desktop.resetSaveFolder(gamePath));
  }

  const folder = location?.folder;
  const detail = !desktop
    ? `This browser (${window.location.origin})`
    : (folder ??
      location?.appData ??
      (location ? "This session only" : error ? "Unavailable" : "Loading…"));

  return {
    store,
    folder,
    detail,
    error,
    desktop: Boolean(desktop && gamePath),
    chooseFolder,
    useAppStorage,
  };
}

export type SaveLocation = ReturnType<typeof useSaveLocation>;
