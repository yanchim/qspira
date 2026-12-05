import { contextBridge, ipcRenderer } from "electron";

import { desktopChannels, type DesktopApi } from "../src/shared/desktop";

const api: DesktopApi = {
  getSaveDirectory: () => ipcRenderer.invoke(desktopChannels.getSaveDirectory),
  openExternal: (url) => ipcRenderer.invoke(desktopChannels.openExternal, url),
  pickQspFile: () => ipcRenderer.invoke(desktopChannels.pickQspFile),
  pickResourceFolder: () => ipcRenderer.invoke(desktopChannels.pickResourceFolder),
  findResource: (root, key) => ipcRenderer.invoke(desktopChannels.findResource, root, key),
  readFile: (path) => ipcRenderer.invoke(desktopChannels.readFile, path),
};

contextBridge.exposeInMainWorld("qspira", api);
