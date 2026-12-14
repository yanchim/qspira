import { savePath, type QspSave, type QspSaveInfo } from "../shared/save-slots.ts";
import { saveTransaction } from "./qsp-save-database.ts";

export async function listSaves(game: string): Promise<QspSaveInfo[]> {
  const saves: QspSaveInfo[] = [];
  await saveTransaction("readonly", (store) => {
    const range = IDBKeyRange.bound([game, -Infinity], [game, Infinity]);
    const request = store.index("gameUpdatedAt").openKeyCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const [, name] = cursor.primaryKey as [string, string];
      const [, updatedAt] = cursor.key as [string, number];
      saves.push({ name, updatedAt });
      cursor.continue();
    };
    return request;
  });
  return saves.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getSave(game: string, name: string): Promise<QspSave | undefined> {
  return saveTransaction("readonly", (store) => store.get([game, savePath(name)]));
}

export function deleteSave(game: string, name: string): Promise<void> {
  return saveTransaction("readwrite", (store) => store.delete([game, savePath(name)]));
}

export async function putSave(
  game: string,
  name: string,
  data: ArrayBuffer,
  overwrite = true,
): Promise<void> {
  if (!game || !data.byteLength) throw new Error("No game or save data available.");
  const entry: QspSave = { game, name: savePath(name), updatedAt: Date.now(), data };
  await saveTransaction("readwrite", (store) => (overwrite ? store.put(entry) : store.add(entry)));
}
