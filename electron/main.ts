import { join } from "node:path";

import { app, BrowserWindow, dialog, ipcMain, session, type IpcMainInvokeEvent } from "electron";

import { desktopChannels } from "../src/shared/desktop";
import { registerExternalLinks } from "./external-links";
import { registerProtocols } from "./protocols";
import { QspFiles } from "./qsp-files";

app.setName("Qspira");

const developmentUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined;
const rendererUrl = developmentUrl || "qsp-app://app/index.html";
let mainWindow: BrowserWindow | null = null;
let files = new QspFiles();

function isAppUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const expected = new URL(rendererUrl);
    return (
      url.protocol === expected.protocol &&
      url.host === expected.host &&
      url.pathname === expected.pathname
    );
  } catch {
    return false;
  }
}

function validateSender(event: IpcMainInvokeEvent): BrowserWindow {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    !isAppUrl(event.senderFrame.url)
  ) {
    throw new Error("File access is only available to the Qspira window.");
  }
  return mainWindow;
}

function registerFileHandlers() {
  ipcMain.handle(desktopChannels.getSaveDirectory, (event) => {
    validateSender(event);
    const profile = event.sender.session.storagePath;
    return profile && join(profile, "IndexedDB");
  });
  ipcMain.handle(desktopChannels.pickQspFile, async (event) => {
    const window = validateSender(event);
    const access = files;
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
      const access = files;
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
    const access = files;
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
    return files.readFile(path);
  });
  ipcMain.handle(desktopChannels.findResource, (event, root: unknown, key: unknown) => {
    validateSender(event);
    return files.findResource(root, key);
  });
  ipcMain.handle(desktopChannels.releaseAccess, (event, access: unknown) => {
    validateSender(event);
    files.release(access);
  });
}

function resetFileAccess() {
  files.clear();
  files = new QspFiles();
}

function createWindow() {
  resetFileAccess();
  const window = new BrowserWindow({
    title: "Qspira",
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = null;
      resetFileAccess();
    }
  });
  window.webContents.on("did-navigate", () => {
    if (mainWindow === window) resetFileAccess();
  });
  window.webContents.on("render-process-gone", () => {
    if (mainWindow === window) resetFileAccess();
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  void window.loadURL(rendererUrl);
}

app
  .whenReady()
  .then(() => {
    registerProtocols(join(import.meta.dirname, "../renderer"), () => files);
    registerFileHandlers();
    registerExternalLinks(validateSender);
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(
        permission === "fullscreen" &&
          webContents === mainWindow?.webContents &&
          isAppUrl(webContents.getURL()),
      );
    });
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (!isAppUrl(details.url) || developmentUrl) {
        callback({});
        return;
      }
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [
            "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: qsp-resource:; media-src 'self' blob: qsp-resource:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'",
          ],
        },
      });
    });
    session.defaultSession.on("will-download", (_event, item) => {
      item.setSaveDialogOptions({
        title: "Save game",
        defaultPath: join(app.getPath("documents"), item.getFilename()),
        filters: [{ name: "QSP save", extensions: ["sav", "qsp-save"] }],
      });
    });
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  })
  .catch((error: unknown) => {
    console.error("Could not start Qspira:", error);
    app.quit();
  });

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
