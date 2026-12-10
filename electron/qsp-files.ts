import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, normalize, relative, sep } from "node:path";

import { resourcePath } from "../src/lib/qsp-resource-path.ts";
import type { DesktopFolder, DesktopQspFile } from "../src/shared/desktop.ts";

export function isWithinDirectory(root: string, path: string): boolean {
  const location = relative(root, path);
  return location !== ".." && !location.startsWith(`..${sep}`) && !isAbsolute(location);
}

async function scanFolder(root: string): Promise<DesktopFolder["resources"]> {
  const resources: DesktopFolder["resources"] = [];
  const directories = [{ path: root, prefix: "" }];
  while (directories.length) {
    const { path, prefix } = directories.pop()!;
    let entries;
    try {
      entries = await readdir(path, { withFileTypes: true });
    } catch (error) {
      if (!prefix) throw error;
      continue;
    }
    for (const entry of entries) {
      const relativePath = prefix + entry.name;
      if (entry.isDirectory())
        directories.push({ path: join(path, entry.name), prefix: `${relativePath}/` });
      else if (entry.isFile()) resources.push(relativePath);
    }
  }
  return resources;
}

let nextGrant = 0;

export class QspFiles {
  private readonly grants = new Map<number, { path: string; folder: boolean }>();
  private readonly openedFiles = new Map<string, string>();
  qspDirectory: string | undefined;

  private grant(path: string, folder: boolean): number {
    const access = ++nextGrant;
    this.grants.set(access, { path, folder });
    return access;
  }

  release(access: unknown) {
    if (typeof access === "number") this.grants.delete(access);
  }

  clear() {
    this.grants.clear();
    this.openedFiles.clear();
  }

  private hasRoot(root: string) {
    return [...this.grants.values()].some((grant) => grant.folder && grant.path === root);
  }

  private canRead(path: string) {
    return [...this.grants.values()].some((grant) =>
      grant.folder ? isWithinDirectory(grant.path, path) : grant.path === path,
    );
  }

  async selectFolder(directory: string): Promise<DesktopFolder> {
    const root = await realpath(directory);
    const resources = await scanFolder(root);
    return { root, resources, access: this.grant(root, true) };
  }

  async selectQspFile(selected: string): Promise<DesktopQspFile> {
    const path = await realpath(selected);
    if (extname(path).toLowerCase() !== ".qsp" || !(await stat(path)).isFile()) {
      throw new Error("Choose a .qsp game file.");
    }
    const folder = await this.selectFolder(dirname(path));
    this.qspDirectory = folder.root;
    return { name: basename(path), path, folder, access: this.grant(path, false) };
  }

  async selectQspLibrary(selected: string, directory: string): Promise<string> {
    const path = await realpath(selected);
    const filename = basename(selected);
    const extension = extname(filename);
    if (
      extension.toLowerCase() !== ".qsp" ||
      path !== join(directory, filename) ||
      !(await stat(path)).isFile()
    ) {
      throw new Error("Choose a .qsp file directly inside this game's mod folder.");
    }
    return basename(filename, extension);
  }

  async resolveFile(requested: unknown): Promise<string> {
    if (typeof requested !== "string" || !isAbsolute(requested)) {
      throw new Error("Invalid file path.");
    }
    const path = await realpath(requested);
    if (!this.canRead(path) || !(await stat(path)).isFile() || !this.canRead(path)) {
      throw new Error("File is outside the selected QSP folders.");
    }
    return path;
  }

  /** Resolve a newly added file after the initial resource scan. */
  findResource(root: unknown, key: unknown): Promise<string | null> {
    return this.findResourcePath(root, key, "file");
  }

  findResourceDirectory(root: unknown, key: unknown): Promise<string | null> {
    return this.findResourcePath(root, key, "directory");
  }

  private async findResourcePath(
    root: unknown,
    key: unknown,
    kind: "file" | "directory",
  ): Promise<string | null> {
    if (typeof root !== "string" || !this.hasRoot(root)) return null;
    if (typeof key !== "string" || !key || key !== resourcePath(key)) return null;
    let path = root;
    const segments = key.split("/");
    try {
      for (const [index, segment] of segments.entries()) {
        const file = index === segments.length - 1 && kind === "file";
        const entries = await readdir(path, { withFileTypes: true });
        const entry = entries.findLast(
          (entry) =>
            entry.name.toLowerCase() === segment && (file ? entry.isFile() : entry.isDirectory()),
        );
        if (!entry) return null;
        path = join(path, entry.name);
      }
      const resolved = await realpath(path);
      if (!isWithinDirectory(root, resolved)) return null;
      const entry = await stat(resolved);
      return this.hasRoot(root) && (kind === "file" ? entry.isFile() : entry.isDirectory())
        ? resolved
        : null;
    } catch (error) {
      if (["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return null;
      throw error;
    }
  }

  saveGamePath(requested: unknown) {
    const path = typeof requested === "string" && this.openedFiles.get(normalize(requested));
    if (!path) throw new Error("Open the game before accessing its saves.");
    return path;
  }

  async readFile(requested: unknown): Promise<ArrayBuffer> {
    if (typeof requested !== "string") throw new Error("Invalid file path.");
    const path = await this.resolveFile(requested);
    const bytes = await readFile(path);
    this.openedFiles.set(normalize(requested), path);
    this.openedFiles.set(path, path);
    const { buffer, byteOffset, byteLength } = bytes;
    return byteOffset === 0 && byteLength === buffer.byteLength
      ? buffer
      : buffer.slice(byteOffset, byteOffset + byteLength);
  }
}
