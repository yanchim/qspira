import { useEffect, useRef, useState } from "react";

import { notify } from "@/lib/notifications";
import type { QspSaveStore } from "@/lib/qsp-save-store";
import {
  manualSaveTarget,
  saveExtension,
  saveName,
  type QspSave,
  type QspSaveInfo,
} from "@/shared/save-slots";

import { deleteSaves, exportSave, readSave, saveErrorMessage } from "./save-operations";
import { useSaveEntries } from "./use-save-entries";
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
  | { kind: "delete"; entries: QspSaveInfo[] };

export function useSaveManager({ game, storage, onSave, onLoad, onClose }: SaveManagerProps) {
  const { store } = storage;
  const { source, entries, loading, listError, refresh, retry } = useSaveEntries(game, store);
  const [name, setName] = useState(() => `Save ${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    source: typeof source;
    confirmation: SaveConfirmation;
  }>();
  const confirmation = pending?.source === source ? pending.confirmation : null;
  const running = useRef(false);
  const active = useRef(true);

  function setConfirmation(value: SaveConfirmation | null) {
    setPending(value && store ? { source, confirmation: value } : undefined);
  }

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function run(action: () => Promise<void>) {
    if (running.current || !active.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      if (active.current) {
        const message = saveErrorMessage(failure);
        setError(message);
        notify("error", "Save operation failed", message);
      }
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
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
    });
  }
  function requireStore() {
    if (!store) throw new Error("Save storage is unavailable.");
    return store;
  }
  async function write(target: string, overwrite: boolean, data?: ArrayBuffer) {
    const destination = requireStore();
    try {
      if (data) {
        await destination.put(game, target, data, overwrite);
        await refresh();
        if (active.current) setConfirmation(null);
      } else {
        await onSave(target, overwrite, destination);
        if (active.current) onClose();
      }
    } catch (failure) {
      if (overwrite || !(failure instanceof Error) || failure.name !== "ConstraintError")
        throw failure;
      if (active.current) setConfirmation({ kind: "overwrite", name: target, data });
    }
  }
  function save() {
    return run(async () => {
      const target = manualSaveTarget(name, entries);
      if (entries.some((entry) => entry.name === target)) {
        setConfirmation({ kind: "overwrite", name: target });
        return;
      }
      await write(target, false);
    });
  }
  function importFile(file: File) {
    return run(async () => {
      if (!saveExtension.test(file.name)) throw new Error("Choose a .sav or .qsp-save file.");
      await write(saveName(file.name), false, await file.arrayBuffer());
    });
  }
  function load(name: string) {
    return run(async () => {
      const save = await readSave(requireStore(), game, name);
      if (active.current) {
        await onLoad(save);
        if (active.current) onClose();
      }
    });
  }
  function download(name: string) {
    return run(async () => {
      const save = await readSave(requireStore(), game, name);
      if (active.current) exportSave(save.data, save.name);
    });
  }
  function confirm() {
    return run(async () => {
      if (!confirmation) return;
      if (confirmation.kind === "overwrite") {
        return write(confirmation.name, true, confirmation.data);
      }
      const selected = confirmation.entries;
      const partial = await deleteSaves(requireStore(), game, selected);
      if (partial) {
        await refresh();
        if (active.current) setConfirmation({ ...confirmation, entries: partial.remaining });
        throw new Error(partial.message);
      }
      if (!active.current) return;
      if (selected.length === 1) notify("success", "Save deleted", selected[0].name);
      else notify("success", `Deleted ${selected.length} saves`);
      await refresh();
      if (active.current) setConfirmation(null);
    });
  }

  return {
    entries,
    name,
    changeName: setName,
    error: error || storage.error || listError,
    busy,
    loading: !storage.error && loading,
    listFailed: Boolean(listError),
    confirmation,
    selectOverwrite,
    selectDelete,
    cancelConfirmation: () => setConfirmation(null),
    confirm,
    retry: () => {
      setError("");
      return retry();
    },
    save,
    importFile,
    load,
    download,
    chooseFolder: () => run(storage.chooseFolder),
    useAppStorage: () => run(storage.useAppStorage),
  };
}
