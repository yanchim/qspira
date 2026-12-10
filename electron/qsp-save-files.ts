import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  access,
  copyFile,
  link,
  lstat,
  open,
  readdir,
  realpath,
  rename,
  rm,
} from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";

import { savePath, type QspSave, type QspSaveInfo } from "../src/lib/qsp-saves.ts";

const unsupportedLink = new Set(["EPERM", "ENOSYS", "ENOTSUP", "EOPNOTSUPP"]);
const saveExtension = /\.(sav|qsp-save)$/i;
const virtualPrefix = "~qsp-";

function hasCode(error: unknown, code: string) {
  return (error as NodeJS.ErrnoException | null)?.code === code;
}

function slotName(value: unknown) {
  if (typeof value !== "string" || !value.isWellFormed()) throw new Error("Invalid save name.");
  const name = savePath(value);
  if (!name) throw new Error("Enter a save name.");
  return name;
}

function portableName(name: string) {
  return (
    saveExtension.test(name) &&
    !name.toLowerCase().startsWith(virtualPrefix) &&
    !/[<>:"/\\|?*]/u.test(name) &&
    !Array.from(name).some((character) => character < " ") &&
    !/^(?:[ .]|(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(?:[ .]|$))/i.test(name)
  );
}

function saveFileName(name: string): string {
  let file = name;
  if (!portableName(name)) {
    // Escape script paths into a single file name inside the selected folder.
    const encoded = name.replace(/[^a-z0-9._-]/gu, (value) =>
      Array.from(Buffer.from(value), (byte) => `%${byte.toString(16).padStart(2, "0")}`).join(""),
    );
    file = `${virtualPrefix}${encoded}.sav`;
  }
  if (Buffer.byteLength(file) > 255)
    throw new Error("This save name is too long for the selected folder.");
  return file;
}

async function existingSlots(folder: string) {
  const entries = await readdir(folder, { withFileTypes: true });
  const slots = new Map<string, string>();
  const encoded: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !saveExtension.test(entry.name)) continue;
    if (entry.name.startsWith(virtualPrefix) && entry.name.endsWith(".sav"))
      encoded.push(entry.name);
    else slots.set(entry.name, entry.name);
  }
  // A literal filename and a previously encoded slot can coexist. Keep both addressable.
  for (const file of encoded.sort((a, b) => a.length - b.length)) {
    let name = file;
    try {
      const decoded = decodeURIComponent(file.slice(virtualPrefix.length, -4));
      if (
        decoded &&
        !slots.has(decoded) &&
        savePath(decoded) === decoded &&
        saveFileName(decoded) === file
      )
        name = decoded;
    } catch {
      // A user-supplied file may also start with the reserved prefix.
    }
    slots.set(name, file);
  }
  return slots;
}

async function fileInfo(path: string) {
  const info = await lstat(path).catch((error: unknown) => {
    if (hasCode(error, "ENOENT")) return undefined;
    throw error;
  });
  if (info && !info.isFile()) throw new Error("The save path is not a regular file.");
  return info;
}

async function directory(path: string) {
  const entry = await lstat(path).catch((error: unknown) => {
    if (hasCode(error, "ENOENT")) return undefined;
    throw error;
  });
  if (!entry) return undefined;
  if (!entry.isDirectory() || (await realpath(path)) !== path) {
    throw new Error("The save folder is no longer accessible at the selected path.");
  }
  return path;
}

export async function writeSaveFile(target: string, data: string | Uint8Array, overwrite = true) {
  const temporary = join(dirname(target), `.qspira-${randomUUID()}.tmp`);
  const file = await open(temporary, "wx");
  try {
    try {
      await file.writeFile(data);
      await file.sync();
    } finally {
      await file.close();
    }
    if (overwrite) {
      await rename(temporary, target);
    } else {
      await link(temporary, target).catch((error: NodeJS.ErrnoException) => {
        // Removable file systems may lack hard links. Exclusive copy still preserves the existing slot.
        if (!unsupportedLink.has(error.code ?? "")) throw error;
        return copyFile(temporary, target, constants.COPYFILE_EXCL);
      });
    }
  } finally {
    await rm(temporary, { force: true });
  }
}

export class QspSaveFiles {
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  async prepare() {
    await access(await this.root(), constants.W_OK);
  }

  private async root() {
    const root = isAbsolute(this.folder) && (await directory(this.folder));
    if (!root) {
      throw new Error(
        "The selected save folder is unavailable. Reconnect it or choose another folder.",
      );
    }
    return root;
  }

  async list(): Promise<QspSaveInfo[]> {
    const folder = await this.root();
    const saves: QspSaveInfo[] = [];
    for (const [name, file] of await existingSlots(folder)) {
      const info = await fileInfo(join(folder, file));
      if (info)
        saves.push({ name, updatedAt: info.mtimeMs, ...(file !== name && { fileName: file }) });
    }
    return saves.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  private async slotPath(slot: unknown) {
    const name = slotName(slot);
    const folder = await this.root();
    if (typeof slot === "string" && (!portableName(name) || slot !== name)) {
      const slots = await existingSlots(folder);
      const existing = slots.get(slot) ?? slots.get(name);
      if (existing) return join(folder, existing);
    }
    return join(folder, saveFileName(name));
  }

  async get(slot: unknown): Promise<Omit<QspSave, "game"> | undefined> {
    const path = await this.slotPath(slot);
    if (!(await fileInfo(path))) return undefined;
    const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(
      (error: unknown) => {
        if (hasCode(error, "ENOENT")) return undefined;
        throw error;
      },
    );
    if (!file) return undefined;
    try {
      const info = await file.stat();
      if (!info.isFile()) throw new Error("The save path is not a regular file.");
      const bytes = await file.readFile();
      return { name: String(slot), updatedAt: info.mtimeMs, data: Uint8Array.from(bytes).buffer };
    } finally {
      await file.close();
    }
  }

  async put(slot: unknown, data: unknown, overwrite: unknown) {
    if (!(data instanceof ArrayBuffer) || !data.byteLength || typeof overwrite !== "boolean") {
      throw new Error("No game or save data available.");
    }
    const target = await this.slotPath(slot);
    try {
      await fileInfo(target);
      await writeSaveFile(target, new Uint8Array(data), overwrite);
      return "saved" as const;
    } catch (error) {
      if (!overwrite && hasCode(error, "EEXIST")) return "exists" as const;
      throw error;
    }
  }

  async delete(file: unknown) {
    // Deletion uses the directory entry captured when the user selected the save.
    if (typeof file !== "string" || basename(file) !== file || !saveExtension.test(file))
      throw new Error("Invalid save filename.");
    const folder = await this.root();
    if (
      process.platform === "win32" &&
      !portableName(file) &&
      !(await readdir(folder)).includes(file)
    )
      throw new Error("Save file no longer exists.");
    const path = join(folder, file);
    if (await fileInfo(path)) await rm(path, { force: true });
  }
}
