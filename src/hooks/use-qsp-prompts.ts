import { useRef, useState } from "react";

import type { QspDialogRequest, QspPrompt } from "@/lib/qsp-dialog";
import type { SaveMode } from "@/lib/qsp-save-session";

type SaveManagerRequest = {
  id: number;
  mode: SaveMode;
  onClose?: () => void;
  notice?: string;
};
type DialogResponse = (value?: string | number) => void;

export function useQspPrompts() {
  const nextId = useRef(0);
  const pendingDialog = useRef<{ id: number; callback: DialogResponse } | null>(null);
  const [dialog, setDialog] = useState<QspDialogRequest | null>(null);
  const saveQueue = useRef<SaveManagerRequest[]>([]);
  const [saveManagers, setSaveManagers] = useState<SaveManagerRequest[]>([]);

  function showDialog(prompt: QspPrompt, callback: DialogResponse) {
    const id = ++nextId.current;
    pendingDialog.current = { id, callback };
    setDialog({ ...prompt, id });
  }

  function resolveDialog(id: number, value?: string | number) {
    const pending = pendingDialog.current;
    if (pending?.id !== id) return false;
    pendingDialog.current = null;
    setDialog(null);
    pending.callback(value);
    return true;
  }

  function publishSaveQueue(requests: SaveManagerRequest[]) {
    saveQueue.current = requests;
    setSaveManagers(requests);
  }

  function openSaveManager(mode: SaveMode, onClose?: () => void, notice?: string) {
    publishSaveQueue([...saveQueue.current, { id: ++nextId.current, mode, onClose, notice }]);
  }

  function closeSaveManager(request: SaveManagerRequest) {
    if (!saveQueue.current.includes(request)) return;
    publishSaveQueue(saveQueue.current.filter((entry) => entry !== request));
    request.onClose?.();
  }

  function clearSaveManagers() {
    publishSaveQueue([]);
  }

  function clearPrompts() {
    pendingDialog.current = null;
    setDialog(null);
    clearSaveManagers();
  }

  return {
    dialog,
    showDialog,
    resolveDialog,
    saveManagers,
    openSaveManager,
    closeSaveManager,
    clearSaveManagers,
    clearPrompts,
  };
}
