import { useEffect, useMemo, useState } from "react";

import { desktop } from "@/lib/desktop";
import { saveStore } from "@/lib/qsp-save-store";
import type { DesktopSaveLocation } from "@/shared/desktop";

export function useSaveLocation(gamePath?: string) {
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
    let active = true;
    void desktop.getSaveLocation(gamePath).then(
      (selected) => {
        if (active) setLocation(selected);
      },
      () => {
        if (active)
          setError("Could not determine the active save location. Choose a folder to continue.");
      },
    );
    return () => {
      active = false;
    };
  }, [gamePath]);

  async function chooseFolder() {
    if (!desktop || !gamePath) return;
    const selected = await desktop.pickSaveFolder(gamePath);
    if (!selected) return;
    setLocation(selected);
    setError("");
  }

  async function useAppStorage() {
    if (!desktop || !gamePath) return;
    setLocation(await desktop.resetSaveFolder(gamePath));
    setError("");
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
