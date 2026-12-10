import { useCallback, useEffect, useRef, useState } from "react";

import { notify } from "@/lib/notifications";
import type { QspSaveStore } from "@/lib/qsp-save-store";
import { exportSave, saveName, savePath, type QspSave, type QspSaveInfo } from "@/lib/qsp-saves";

import type { SaveLocation } from "./use-save-location";

export type SaveManagerProps = {
  game: string;
  gameName: string;
  mode: "save" | "load";
  storage: SaveLocation;
  onSave: (name: string, overwrite: boolean, store: QspSaveStore) => Promise<void>;
  onLoad: (save: QspSave) => Promise<void>;
  onClose: () => void;
};
export type SaveConfirmation =
  | { kind: "overwrite"; name: string; data?: ArrayBuffer }
  | { kind: "delete"; entries: QspSaveInfo[]; game: string };
function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "";
}
function errorMessage(error: unknown): string {
  if (errorName(error) === "QuotaExceededError")
    return "Storage is full. Free some device storage and try again.";
  if (errorName(error) === "SecurityError")
    return "Local storage is unavailable. Check this browser's storage permissions.";
  return error instanceof Error ? error.message : String(error);
}

export function useSaveManager({ game, storage, onSave, onLoad, onClose }: SaveManagerProps) {
  const { store } = storage;
  const [entries, setEntries] = useState<QspSaveInfo[]>([]);
  const [listedStore, setListedStore] = useState<QspSaveStore>();
  const [name, setName] = useState(() => `Save ${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listFailed, setListFailed] = useState(false);
  const [pending, setPending] = useState<{ store: QspSaveStore; confirmation: SaveConfirmation }>();
  const confirmation = pending?.store === store ? (pending?.confirmation ?? null) : null;
  const running = useRef(false);
  const active = useRef(true);

  function setConfirmation(value: SaveConfirmation | null) {
    setPending(value && store ? { store, confirmation: value } : undefined);
  }

  const listRequest = useRef(0);
  const refresh = useCallback(() => {
    if (!store) return;
    const request = ++listRequest.current;
    const current = () => active.current && request === listRequest.current;
    return store
      .list(game)
      .then((saves) => {
        if (current()) {
          setEntries(saves);
          setListFailed(false);
          return saves;
        }
      })
      .catch((failure) => {
        if (current()) {
          setError(errorMessage(failure));
          setListFailed(true);
        }
      })
      .finally(() => {
        if (current()) {
          setListedStore(store);
          setLoading(false);
        }
      });
  }, [game, store]);

  useEffect(() => {
    active.current = true;
    void refresh();
    return () => {
      active.current = false;
      listRequest.current += 1;
    };
  }, [refresh]);

  async function run(action: () => Promise<void>) {
    if (running.current || !active.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      if (active.current) {
        setError(errorMessage(failure));
        notify("error", "Save operation failed", errorMessage(failure));
      }
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }

  function retry() {
    setLoading(true);
    setError("");
    void refresh();
  }
  function selectOverwrite(value: string) {
    setError("");
    setName(value);
    setConfirmation({ kind: "overwrite", name: value });
  }
  function selectDelete(names: string[]) {
    if (!names.length) return;
    setError("");
    const selected = new Set(names);
    setConfirmation({
      kind: "delete",
      entries: entries.filter((entry) => selected.has(entry.name)),
      game,
    });
  }
  function requireStore() {
    if (!store) throw new Error("Save storage is unavailable.");
    return store;
  }
  function save() {
    return run(async () => {
      const path = savePath(name.trim());
      // Keep an existing script slot exact, including extensionless names.
      const target = entries.some((entry) => entry.name === path)
        ? path
        : path.slice(0, path.lastIndexOf("/") + 1) + saveName(path);
      if (entries.some((entry) => entry.name === target)) {
        setConfirmation({ kind: "overwrite", name: target });
        return;
      }
      try {
        await onSave(target, false, requireStore());
        if (active.current) onClose();
      } catch (failure) {
        if (errorName(failure) !== "ConstraintError") throw failure;
        if (active.current) setConfirmation({ kind: "overwrite", name: target });
      }
    });
  }
  function importFile(file: File) {
    return run(async () => {
      if (!/\.(sav|qsp-save)$/i.test(file.name))
        throw new Error("Choose a .sav or .qsp-save file.");
      const target = saveName(file.name);
      const data = await file.arrayBuffer();
      try {
        await requireStore().put(game, target, data, false);
        await refresh();
      } catch (failure) {
        if (errorName(failure) !== "ConstraintError") throw failure;
        if (active.current) setConfirmation({ kind: "overwrite", name: target, data });
      }
    });
  }
  async function read(name: string) {
    const save = await requireStore().get(game, name);
    if (!save)
      throw new Error("Save file no longer exists. Reopen the save manager to refresh the list.");
    return save;
  }
  function load(name: string) {
    return run(async () => {
      const save = await read(name);
      if (active.current) {
        await onLoad(save);
        if (active.current) onClose();
      }
    });
  }
  function download(name: string) {
    return run(async () => {
      const save = await read(name);
      if (active.current) exportSave(save.data, save.name);
    });
  }
  function confirm() {
    return run(async () => {
      if (!confirmation) return;
      if (confirmation.kind === "overwrite") {
        if (confirmation.data) {
          await requireStore().put(game, confirmation.name, confirmation.data, true);
          await refresh();
          if (active.current) setConfirmation(null);
        } else {
          await onSave(confirmation.name, true, requireStore());
          if (active.current) onClose();
        }
        return;
      }
      const target = requireStore();
      const selected = confirmation.entries;
      let deleted = 0;
      try {
        for (const entry of selected) {
          await target.delete(confirmation.game, entry.fileName ?? entry.name);
          deleted++;
        }
      } catch (failure) {
        if (!deleted) throw failure;
        await refresh();
        if (active.current) setConfirmation({ ...confirmation, entries: selected.slice(deleted) });
        throw new Error(`Deleted ${deleted} of ${selected.length} saves. ${errorMessage(failure)}`);
      }
      if (!active.current) return;
      if (selected.length === 1) notify("success", "Save deleted", selected[0].name);
      else notify("success", `Deleted ${selected.length} saves`);
      await refresh();
      if (active.current) setConfirmation(null);
    });
  }

  return {
    entries: listedStore === store ? entries : [],
    name,
    changeName: setName,
    error: error || storage.error,
    busy,
    loading: !storage.error && (loading || listedStore !== store),
    listFailed: listedStore === store && listFailed,
    confirmation,
    selectOverwrite,
    selectDelete,
    cancelConfirmation: () => setConfirmation(null),
    confirm,
    retry,
    save,
    importFile,
    load,
    download,
    chooseFolder: () => run(storage.chooseFolder),
    useAppStorage: () => run(storage.useAppStorage),
  };
}
