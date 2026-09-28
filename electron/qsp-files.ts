import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, sep } from "node:path";

import type { DesktopFolder, DesktopQspFile } from "../src/shared/desktop.ts";

export function isWithinDirectory(root: string, path: string): boolean {
  const location = relative(root, path);
  return location !== ".." && !location.startsWith(`..${sep}`) && !isAbsolute(location);
}

async function scanFolder(root: string): Promise<DesktopFolder["resources"]> {
  const resources: DesktopFolder["resources"] = [];
  const directories = [root];
  while (directories.length) {
    const directory = directories.pop()!;
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (directory === root) throw error;
      continue;
    }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) directories.push(path);
      else if (entry.isFile()) {
        resources.push({ relativePath: relative(root, path).split(sep).join("/"), path });
      }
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

  async readFile(requested: unknown): Promise<ArrayBuffer> {
    const path = await this.resolveFile(requested);
    const bytes = await readFile(path);
    return Uint8Array.from(bytes).buffer;
  }
}
