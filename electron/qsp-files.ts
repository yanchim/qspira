import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, sep } from "node:path";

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

export class QspFiles {
  private readonly roots = new Set<string>();
  qspDirectory: string | undefined;

  async selectFolder(directory: string): Promise<DesktopFolder> {
    const root = await realpath(directory);
    const resources = await scanFolder(root);
    this.roots.add(root);
    return { root, resources };
  }

  async selectQspFile(selected: string): Promise<DesktopQspFile> {
    const path = await realpath(selected);
    if (extname(path).toLowerCase() !== ".qsp" || !(await stat(path)).isFile()) {
      throw new Error("Choose a .qsp game file.");
    }
    const folder = await this.selectFolder(dirname(path));
    this.qspDirectory = folder.root;
    return { name: basename(path), path, folder };
  }

  async resolveFile(requested: unknown): Promise<string> {
    if (typeof requested !== "string" || !isAbsolute(requested)) {
      throw new Error("Invalid file path.");
    }
    const path = await realpath(requested);
    if (
      ![...this.roots].some((root) => isWithinDirectory(root, path)) ||
      !(await stat(path)).isFile()
    ) {
      throw new Error("File is outside the selected QSP folders.");
    }
    return path;
  }

  /** Resolve a newly added file after the initial resource scan. */
  async findResource(root: unknown, key: unknown): Promise<string | null> {
    if (typeof root !== "string" || !this.roots.has(root)) return null;
    if (typeof key !== "string" || !key || key !== resourcePath(key)) return null;
    let path = root;
    const segments = key.split("/");
    try {
      for (const [index, segment] of segments.entries()) {
        const last = index === segments.length - 1;
        const entries = await readdir(path, { withFileTypes: true });
        const entry = entries.findLast(
          (entry) =>
            entry.name.toLowerCase() === segment && (last ? entry.isFile() : entry.isDirectory()),
        );
        if (!entry) return null;
        path = join(path, entry.name);
      }
      const resolved = await realpath(path);
      return isWithinDirectory(root, resolved) && (await stat(resolved)).isFile() ? resolved : null;
    } catch (error) {
      if (["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return null;
      throw error;
    }
  }

  async readFile(requested: unknown): Promise<ArrayBuffer> {
    const path = await this.resolveFile(requested);
    const bytes = await readFile(path);
    const { buffer, byteOffset, byteLength } = bytes;
    return byteOffset === 0 && byteLength === buffer.byteLength
      ? buffer
      : buffer.slice(byteOffset, byteOffset + byteLength);
  }
}
