import { contextBridge, ipcRenderer } from "electron";

import { desktopChannels, type DesktopApi } from "../src/shared/desktop";

const api: DesktopApi = {
  checkForUpdate: () => ipcRenderer.invoke(desktopChannels.checkForUpdate),
  copyText: (text) => ipcRenderer.invoke(desktopChannels.copyText, text),
  getSaveLocation: (gamePath) => ipcRenderer.invoke(desktopChannels.getSaveLocation, gamePath),
  pickSaveFolder: (gamePath) => ipcRenderer.invoke(desktopChannels.pickSaveFolder, gamePath),
  resetSaveFolder: (gamePath) => ipcRenderer.invoke(desktopChannels.resetSaveFolder, gamePath),
  useSaveFiles: (gamePath, folder, operation, ...args) =>
    ipcRenderer.invoke(desktopChannels.useSaveFiles, gamePath, folder, operation, ...args),
  openExternal: (url) => ipcRenderer.invoke(desktopChannels.openExternal, url),
  pickQspFile: () => ipcRenderer.invoke(desktopChannels.pickQspFile),
  pickQspLibrary: (root, directory) =>
    ipcRenderer.invoke(desktopChannels.pickQspLibrary, root, directory),
  pickResourceFolder: () => ipcRenderer.invoke(desktopChannels.pickResourceFolder),
  findResource: (root, key) => ipcRenderer.invoke(desktopChannels.findResource, root, key),
  readFile: (path) => ipcRenderer.invoke(desktopChannels.readFile, path),
  releaseAccess: (access) => ipcRenderer.invoke(desktopChannels.releaseAccess, access),
};

if (process.platform === "win32" || process.platform === "linux") {
  api.setTitleBarColors = (background, foreground, theme) =>
    ipcRenderer.invoke(desktopChannels.setTitleBarColors, background, foreground, theme);
}

contextBridge.exposeInMainWorld("qspira", api);
