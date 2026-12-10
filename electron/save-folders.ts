import { createHash } from "node:crypto";
import { mkdir, readFile, rm } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

import { writeSaveFile } from "./qsp-save-files.ts";

/** Each game's preference can be updated independently by any running instance. */
export class SaveFolders {
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  private file(game: string) {
    return join(this.directory, createHash("sha256").update(game).digest("hex") + ".json");
  }

  async get(game: string): Promise<string | null> {
    try {
      const folder: unknown = JSON.parse(await readFile(this.file(game), "utf8"));
      if (typeof folder !== "string" || !isAbsolute(folder))
        throw new Error("Invalid save folder setting.");
      return folder;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async set(game: string, folder: string | null) {
    const target = this.file(game);
    if (folder === null) {
      await rm(target, { force: true });
      return;
    }
    await mkdir(this.directory, { recursive: true });
    await writeSaveFile(target, JSON.stringify(folder));
  }
}
