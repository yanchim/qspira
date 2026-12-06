import { contextBridge, ipcRenderer } from "electron";

import { desktopChannels, type DesktopApi } from "../src/shared/desktop";

const api: DesktopApi = {
  getSaveDirectory: () => ipcRenderer.invoke(desktopChannels.getSaveDirectory),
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
  api.setTitleBarColors = (background, foreground) =>
    ipcRenderer.invoke(desktopChannels.setTitleBarColors, background, foreground);
}

contextBridge.exposeInMainWorld("qspira", api);
