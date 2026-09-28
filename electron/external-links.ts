import { ipcMain, shell, type IpcMainInvokeEvent } from "electron";

import { desktopChannels } from "../src/shared/desktop";
import { externalUrl } from "../src/shared/external-url";

export function registerExternalLinks(validateSender: (event: IpcMainInvokeEvent) => unknown) {
  ipcMain.handle(desktopChannels.openExternal, async (event, value: unknown) => {
    validateSender(event);
    const url = externalUrl(value);
    if (!url) throw new Error("Only HTTP and HTTPS links can be opened.");
    await shell.openExternal(url);
  });
}
