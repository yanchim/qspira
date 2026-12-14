export type QspSave = { game: string; name: string; updatedAt: number; data: ArrayBuffer };

export type QspSaveInfo = Omit<QspSave, "game" | "data"> & { fileName?: string };

export const saveExtension = /\.(sav|qsp-save)$/i;

export function saveName(path: string, fallback = "Save"): string {
  const name = path.replace(/\\/g, "/").split("/").pop()?.trim() || fallback.replace(/\.qsp$/i, "");
  return saveExtension.test(name) ? name : `${name}.sav`;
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

/** Keep existing script slots exact, including extensionless names. */
export function manualSaveTarget(input: string, entries: readonly QspSaveInfo[]) {
  const path = savePath(input.trim());
  if (entries.some((entry) => entry.name === path)) return path;
  return path.slice(0, path.lastIndexOf("/") + 1) + saveName(path);
}
