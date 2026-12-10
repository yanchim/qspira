import { realpath } from "node:fs/promises";
import { basename, join } from "node:path";

import { app, dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from "electron";

import { desktopChannels, type DesktopSaveLocation } from "../src/shared/desktop.ts";
import { QspSaveFiles } from "./qsp-save-files";
import { SaveFolders } from "./save-folders";

export function registerSaveHandlers(
  validateSender: (event: IpcMainInvokeEvent) => BrowserWindow,
  gamePathFor: (path: unknown) => string,
) {
  const folders = new SaveFolders(join(app.getPath("userData"), "save-folders"));
  let changing = false;

  async function location(
    event: IpcMainInvokeEvent,
    requested: unknown,
  ): Promise<DesktopSaveLocation> {
    const gamePath = gamePathFor(requested);
    const profile = event.sender.session.storagePath;
    return {
      appData: profile && join(profile, "IndexedDB"),
      gamePath,
      folder: await folders.get(gamePath),
    };
  }

  ipcMain.handle(desktopChannels.getSaveLocation, (event, requested: unknown) => {
    validateSender(event);
    return location(event, requested);
  });

  ipcMain.handle(desktopChannels.pickSaveFolder, async (event, requested: unknown) => {
    const window = validateSender(event);
    const gamePath = gamePathFor(requested);
    if (changing) throw new Error("A save folder change is already in progress.");
    changing = true;
    try {
      const title = `Choose save folder for ${basename(gamePath)}`;
      const result = await dialog.showOpenDialog(window, {
        title,
        ...(process.platform === "darwin" && { message: title }),
        defaultPath: (await folders.get(gamePath)) ?? app.getPath("documents"),
        properties: ["openDirectory", "createDirectory"],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      validateSender(event);
      const selected = await realpath(result.filePaths[0]);
      await new QspSaveFiles(selected).prepare();
      validateSender(event);
      gamePathFor(requested);
      await folders.set(gamePath, selected);
      return location(event, requested);
    } finally {
      changing = false;
    }
  });

  ipcMain.handle(desktopChannels.resetSaveFolder, async (event, requested: unknown) => {
    validateSender(event);
    const gamePath = gamePathFor(requested);
    if (changing) throw new Error("A save folder change is already in progress.");
    changing = true;
    try {
      await folders.set(gamePath, null);
      return location(event, requested);
    } finally {
      changing = false;
    }
  });

  ipcMain.handle(
    desktopChannels.useSaveFiles,
    async (event, requested: unknown, expected: unknown, action: unknown, ...args: unknown[]) => {
      validateSender(event);
      const gamePath = gamePathFor(requested);
      const folder = await folders.get(gamePath);
      if (!folder || expected !== folder) throw new Error("The save folder changed. Try again.");
      const files = new QspSaveFiles(folder);
      switch (action) {
        case "list":
          return files.list();
        case "get":
          return files.get(args[0]);
        case "put":
          return files.put(args[0], args[1], args[2]);
        case "delete":
          return files.delete(args[0]);
        default:
          throw new Error("Invalid save file operation.");
      }
    },
  );
}
