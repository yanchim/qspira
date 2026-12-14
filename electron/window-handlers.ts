import {
  app,
  clipboard,
  ipcMain,
  nativeTheme,
  net,
  systemPreferences,
  type BrowserWindow,
  type IpcMainInvokeEvent,
} from "electron";

import { desktopChannels } from "../src/shared/desktop";
import { checkForUpdate } from "./release-check";

export function registerWindowHandlers(
  validateSender: (event: IpcMainInvokeEvent) => BrowserWindow,
) {
  ipcMain.handle(desktopChannels.checkForUpdate, (event) => {
    validateSender(event);
    if (!app.isPackaged) return null;
    return checkForUpdate(app.getVersion(), (url, options) => net.fetch(url, options));
  });

  ipcMain.handle(desktopChannels.copyText, (event, text: unknown) => {
    validateSender(event);
    if (typeof text !== "string") throw new TypeError("Expected clipboard text.");
    return clipboard.writeText(text);
  });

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
