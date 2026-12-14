import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LatestRequest } from "@/lib/latest-request";
import type { QspSaveStore } from "@/lib/qsp-save-store";
import type { QspSaveInfo } from "@/shared/save-slots";

import { saveErrorMessage } from "./save-operations";

type Source = { store?: QspSaveStore; game: string };
type Listing = { source: Source; entries: QspSaveInfo[]; error: string };

export function useSaveEntries(game: string, store?: QspSaveStore) {
  // Reset the list and confirmations even when switching back to the same store.
  const source = useMemo(() => ({ game, store }), [game, store]);
  const [listing, setListing] = useState<Listing>();
  const active = useRef<{ source: Source; requests: LatestRequest } | null>(null);

  const refresh = useCallback(() => {
    // A write to the previous folder can finish after the new list has started.
    if (!source.store || active.current?.source !== source) return;
    const current = active.current.requests.start();
    return source.store.list(source.game).then(
      (entries) => {
        if (current()) setListing({ source, entries, error: "" });
      },
      (failure) => {
        if (current()) setListing({ source, entries: [], error: saveErrorMessage(failure) });
      },
    );
  }, [source]);

  useEffect(() => {
    if (!source.store) return;
    const requests = new LatestRequest();
    active.current = { source, requests };
    void refresh();
    return () => {
      requests.cancel();
      active.current = null;
    };
  }, [source, refresh]);

  const result = listing?.source === source ? listing : undefined;
  return {
    source,
    entries: result?.entries ?? [],
    listError: result?.error ?? "",
    loading: !result,
    refresh,
    retry() {
      setListing(undefined);
      return refresh();
    },
  };
}
