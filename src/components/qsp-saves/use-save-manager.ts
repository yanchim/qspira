import { useCallback, useEffect, useRef, useState } from "react";

import { notify } from "@/lib/notifications";
import {
  deleteSave,
  exportSave,
  getSave,
  listSaves,
  otherSaveBuilds,
  putSave,
  saveName,
  savePath,
  type QspSave,
  type QspSaveInfo,
  type SaveBuild,
} from "@/lib/qsp-saves";

export type SaveManagerProps = {
  game: string;
  gameName: string;
  fileName: string;
  mode: "save" | "load";
  onSave: (name: string, overwrite: boolean) => Promise<void>;
  onLoad: (save: QspSave, fromOtherBuild: boolean) => Promise<void>;
  onClose: () => void;
};
export type SaveConfirmation =
  | { kind: "overwrite"; name: string; data?: ArrayBuffer }
  | { kind: "delete"; name: string; game: string };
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

export function useSaveManager({
  game,
  fileName,
  mode,
  onSave,
  onLoad,
  onClose,
}: SaveManagerProps) {
  const [builds, setBuilds] = useState<SaveBuild[]>([]);
  const [source, setSource] = useState(game);
  const [entries, setEntries] = useState<QspSaveInfo[]>([]);
  const [name, setName] = useState(() => `Save ${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listFailed, setListFailed] = useState(false);
  const [confirmation, setConfirmation] = useState<SaveConfirmation | null>(null);
  const running = useRef(false);
  const active = useRef(true);

  const listRequest = useRef(0);
  const refresh = useCallback(() => {
    const request = ++listRequest.current;
    const current = () => active.current && request === listRequest.current;
    return listSaves(source)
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
        if (current()) setLoading(false);
      });
  }, [source]);

  useEffect(() => {
    if (mode !== "load") return;
    let current = true;
    void otherSaveBuilds(game, fileName).then(
      (values) => {
        if (current) setBuilds(values);
      },
      (failure) => {
        if (current) setError(errorMessage(failure));
      },
    );
    return () => {
      current = false;
    };
  }, [mode, game, fileName]);

  function chooseBuild(key: string) {
    if (key === source) return;
    listRequest.current++;
    setLoading(true);
    setEntries([]);
    setError("");
    setConfirmation(null);
    setSource(key);
  }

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
  function selectDelete(entry: QspSaveInfo) {
    setError("");
    setConfirmation({ kind: "delete", name: entry.name, game: entry.game });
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
        await onSave(target, false);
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
        await putSave(game, target, data, false, fileName);
        await refresh();
      } catch (failure) {
        if (errorName(failure) !== "ConstraintError") throw failure;
        if (active.current) setConfirmation({ kind: "overwrite", name: target, data });
      }
    });
  }
  async function read(name: string) {
    const save = await getSave(source, name);
    if (!save)
      throw new Error("Save file no longer exists. Reopen the save manager to refresh the list.");
    return save;
  }
  function load(name: string) {
    return run(async () => {
      const save = await read(name);
      if (active.current) {
        await onLoad(save, source !== game);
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
          await putSave(game, confirmation.name, confirmation.data, true, fileName);
          await refresh();
          if (active.current) setConfirmation(null);
        } else {
          await onSave(confirmation.name, true);
          if (active.current) onClose();
        }
        return;
      }
      await deleteSave(confirmation.game, confirmation.name);
      if (!active.current) return;
      notify("success", "Save deleted", confirmation.name);
      const remaining = await refresh();
      if (!active.current) return;
      setConfirmation(null);
      if (confirmation.game !== game && remaining?.length === 0) {
        setBuilds((values) => values.filter((build) => build.game !== confirmation.game));
        chooseBuild(game);
      }
    });
  }

  return {
    builds,
    source,
    chooseBuild,
    entries,
    name,
    changeName: setName,
    error,
    busy,
    loading,
    listFailed,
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
  };
}
