import { saveTransaction } from "./qsp-save-database.ts";

export type QspSave = { game: string; name: string; updatedAt: number; data: ArrayBuffer };

export type QspSaveInfo = Omit<QspSave, "game" | "data"> & { fileName?: string };

export function saveName(path: string, fallback = "Save"): string {
  const name = path.replace(/\\/g, "/").split("/").pop()?.trim() || fallback.replace(/\.qsp$/i, "");
  return /\.(sav|qsp-save)$/i.test(name) ? name : `${name}.sav`;
}

/** The library is a virtual filesystem. Only exported downloads need a basename. */
export function savePath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  const parts: string[] = [];
  for (const part of normalized.split("/")) {
    if (!part || part === ".") continue;
    if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
    else parts.push(part);
  }
  return (
    (normalized.startsWith("//") ? "//" : normalized.startsWith("/") ? "/" : "") + parts.join("/")
  );
}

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

export function exportSave(data: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = saveName(name);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
