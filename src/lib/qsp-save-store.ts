import type { DesktopSaveLocation } from "../shared/desktop.ts";
import { deleteSave, getSave, listSaves, putSave } from "./qsp-saves.ts";

const appStore = {
  list: listSaves,
  get: getSave,
  put: putSave,
  delete: deleteSave,
};

export type QspSaveStore = typeof appStore;

export function saveStore(location: DesktopSaveLocation | null): QspSaveStore {
  const desktop = typeof window === "undefined" ? undefined : window.qspira;
  if (!location?.folder || !desktop) return appStore;
  const { gamePath, folder } = location;
  return {
    list: () => desktop.useSaveFiles(gamePath, folder, "list"),
    async get(game, name) {
      const save = await desktop.useSaveFiles(gamePath, folder, "get", name);
      return save && { ...save, game };
    },
    async put(_game, name, data, overwrite = true) {
      if (
        (await desktop.useSaveFiles(gamePath, folder, "put", name, data, overwrite)) === "exists"
      ) {
        throw new DOMException("A save already exists with this name.", "ConstraintError");
      }
    },
    delete: (_game, name) => desktop.useSaveFiles(gamePath, folder, "delete", name),
  };
}

export async function activeSaveStore(gamePath?: string): Promise<QspSaveStore> {
  const desktop = typeof window === "undefined" ? undefined : window.qspira;
  return saveStore(desktop && gamePath ? await desktop.getSaveLocation(gamePath) : null);
}
