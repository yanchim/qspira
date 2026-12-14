import type { QspSaveStore } from "@/lib/qsp-save-store";
import { saveName, type QspSaveInfo } from "@/shared/save-slots";

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "";
}
export function saveErrorMessage(error: unknown): string {
  if (errorName(error) === "QuotaExceededError")
    return "Storage is full. Free some device storage and try again.";
  if (errorName(error) === "SecurityError")
    return "Local storage is unavailable. Check this browser's storage permissions.";
  return error instanceof Error ? error.message : String(error);
}

export async function readSave(store: QspSaveStore, game: string, name: string) {
  const save = await store.get(game, name);
  if (!save)
    throw new Error("Save file no longer exists. Reopen the save manager to refresh the list.");
  return save;
}

export async function deleteSaves(store: QspSaveStore, game: string, selected: QspSaveInfo[]) {
  let deleted = 0;
  try {
    for (const entry of selected) {
      await store.delete(game, entry.fileName ?? entry.name);
      deleted++;
    }
  } catch (failure) {
    if (!deleted) throw failure;
    return {
      remaining: selected.slice(deleted),
      message: `Deleted ${deleted} of ${selected.length} saves. ${saveErrorMessage(failure)}`,
    };
  }
}

export function exportSave(data: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = saveName(name);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
