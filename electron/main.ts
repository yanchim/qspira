import { join } from "node:path";

import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeTheme,
  session,
  systemPreferences,
  type IpcMainInvokeEvent,
  type MessageBoxOptions,
  type WebContents,
} from "electron";

import { desktopChannels } from "../src/shared/desktop";
import { registerExternalLinks } from "./external-links";
import { registerProtocols } from "./protocols";
import { QspFiles } from "./qsp-files";
import { registerSaveHandlers } from "./save-handlers";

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

function canUseFullscreen(
  webContents: WebContents | null,
  permission: string,
  { isMainFrame, requestingUrl }: { isMainFrame: boolean; requestingUrl?: string },
): boolean {
  return (
    permission === "fullscreen" &&
    webContents === mainWindow?.webContents &&
    isMainFrame &&
    requestingUrl !== undefined &&
    isAppUrl(requestingUrl) &&
    isAppUrl(webContents.getURL())
  );
}

function validateSender(event: IpcMainInvokeEvent): BrowserWindow {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    !isAppUrl(event.senderFrame.url)
  ) {
    throw new Error("This operation is only available to the Qspira window.");
  }
  return mainWindow;
}

function registerTitleBarHandler() {
  if (process.platform !== "win32" && process.platform !== "linux") return;

  ipcMain.handle(
    desktopChannels.setTitleBarColors,
    (event, background: unknown, foreground: unknown, theme: unknown) => {
      const window = validateSender(event);
      const colorPattern = /^#[0-9a-f]{6}$/i;
      if (
        typeof background !== "string" ||
        !colorPattern.test(background) ||
        typeof foreground !== "string" ||
        !colorPattern.test(foreground)
      ) {
        throw new TypeError("Expected sRGB title bar colors.");
      }
      if (theme !== "system" && theme !== "light" && theme !== "dark") {
        throw new TypeError("Expected a supported theme.");
      }

      if (process.platform === "win32" && nativeTheme.themeSource !== theme) {
        // Windows draws caption button hover states using Electron's native theme.
        nativeTheme.themeSource = theme;
      }

      const forcedColors = process.platform === "win32" && nativeTheme.inForcedColorsMode;
      window.setTitleBarOverlay({
        color: forcedColors ? systemPreferences.getColor("window") : background,
        symbolColor: forcedColors ? systemPreferences.getColor("window-text") : foreground,
      });
    },
  );
}

function registerFileHandlers() {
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
    titleBarStyle: "hidden",
    ...(process.platform === "darwin"
      ? { titleBarOverlay: true, trafficLightPosition: { x: 14, y: 15 } }
      : {
          // Leave room below the Windows controls for the toolbar's divider.
          titleBarOverlay: { height: process.platform === "win32" ? 43 : 44 },
        }),
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  let recovering = false;

  function loadPlayer() {
    void window.loadURL(rendererUrl).catch((error: unknown) => {
      if (mainWindow !== window) return;
      console.error("Could not load the player:", error);
      void recoverPlayer("Qspira could not load.");
    });
  }

  async function recoverPlayer(message: string) {
    if (recovering || mainWindow !== window) return;
    recovering = true;
    const options: MessageBoxOptions = {
      type: "error",
      title: "Qspira",
      message,
      detail: "Reopen the player to continue.",
      buttons: ["Reopen", "Close"],
      defaultId: 0,
      cancelId: 1,
    };
    let response = options.cancelId;
    try {
      const result = await (window.isVisible()
        ? dialog.showMessageBox(window, options)
        : dialog.showMessageBox(options));
      response = result.response;
    } catch (error) {
      console.error("Could not show the recovery dialog:", error);
    } finally {
      recovering = false;
    }
    if (mainWindow !== window) return;
    if (response === 0) loadPlayer();
    else window.close();
  }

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
  window.webContents.on("render-process-gone", (_event, details) => {
    if (mainWindow !== window) return;
    resetFileAccess();
    console.error("The player stopped:", details);
    void recoverPlayer("Qspira's player stopped unexpectedly.");
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  loadPlayer();
}

app
  .whenReady()
  .then(() => {
    registerProtocols(join(import.meta.dirname, "../renderer"), () => files);
    registerTitleBarHandler();
    registerFileHandlers();
    registerSaveHandlers(validateSender, (path) => files.saveGamePath(path));
    registerExternalLinks(validateSender);
    ipcMain.handle(desktopChannels.copyText, (event, text: unknown) => {
      validateSender(event);
      if (typeof text !== "string") throw new TypeError("Expected clipboard text.");
      return clipboard.writeText(text);
    });
    session.defaultSession.setPermissionCheckHandler((webContents, permission, _origin, details) =>
      canUseFullscreen(webContents, permission, details),
    );
    session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback, details) => {
        callback(canUseFullscreen(webContents, permission, details));
      },
    );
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
