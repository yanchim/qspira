import { dialog, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from "electron";

import { desktopChannels } from "../src/shared/desktop";
import type { QspFiles } from "./qsp-files";

export function registerFileHandlers(
  validateSender: (event: IpcMainInvokeEvent) => BrowserWindow,
  getFiles: () => QspFiles,
) {
  ipcMain.handle(desktopChannels.pickQspFile, async (event) => {
    const window = validateSender(event);
    const access = getFiles();
    const result = await dialog.showOpenDialog(window, {
      title: "Open QSP game",
      defaultPath: access.qspDirectory,
      filters: [{ name: "QSP game", extensions: ["qsp"] }],
      properties: ["openFile"],
    });
    return result.canceled || !result.filePaths[0]
      ? null
      : access.selectQspFile(result.filePaths[0]);
  });
  ipcMain.handle(
    desktopChannels.pickQspLibrary,
    async (event, root: unknown, directory: unknown) => {
      const window = validateSender(event);
      const access = getFiles();
      const folder = await access.findResourceDirectory(root, directory);
      if (!folder) throw new Error("The mod folder was not found in the selected game resources.");
      const result = await dialog.showOpenDialog(window, {
        title: "Choose a QSP mod",
        defaultPath: folder,
        filters: [{ name: "QSP mod", extensions: ["qsp"] }],
        properties: ["openFile"],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      if ((await access.findResourceDirectory(root, directory)) !== folder) return null;
      return access.selectQspLibrary(result.filePaths[0], folder);
    },
  );
  ipcMain.handle(desktopChannels.pickResourceFolder, async (event) => {
    const window = validateSender(event);
    const access = getFiles();
    const result = await dialog.showOpenDialog(window, {
      title: "Choose resource folder",
      defaultPath: access.qspDirectory,
      properties: ["openDirectory"],
    });
    return result.canceled || !result.filePaths[0]
      ? null
      : access.selectFolder(result.filePaths[0]);
  });
  ipcMain.handle(desktopChannels.readFile, (event, path: unknown) => {
    validateSender(event);
    return getFiles().readFile(path);
  });
  ipcMain.handle(desktopChannels.findResource, (event, root: unknown, key: unknown) => {
    validateSender(event);
    return getFiles().findResource(root, key);
  });
  ipcMain.handle(desktopChannels.releaseAccess, (event, access: unknown) => {
    validateSender(event);
    getFiles().release(access);
  });
}
