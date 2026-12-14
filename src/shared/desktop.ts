import type { QspSave, QspSaveInfo } from "../lib/qsp-saves.ts";

export type DesktopFolder = {
  access: number;
  root: string;
  resources: string[];
};

export type DesktopQspFile = {
  access: number;
  name: string;
  path: string;
  folder: DesktopFolder;
};

export type Theme = "system" | "light" | "dark";

export type DesktopSaveLocation = {
  gamePath: string;
  appData: string | null;
  folder: string | null;
};

type SaveOperations = {
  list: { args: []; result: QspSaveInfo[] };
  get: { args: [name: string]; result: Omit<QspSave, "game"> | undefined };
  put: { args: [name: string, data: ArrayBuffer, overwrite: boolean]; result: "saved" | "exists" };
  delete: { args: [name: string]; result: void };
};

export type DesktopApi = {
  checkForUpdate: () => Promise<string | null>;
  copyText: (text: string) => Promise<void>;
  setTitleBarColors?: (background: string, foreground: string, theme: Theme) => Promise<void>;
  getSaveLocation: (gamePath: string) => Promise<DesktopSaveLocation>;
  pickSaveFolder: (gamePath: string) => Promise<DesktopSaveLocation | null>;
  resetSaveFolder: (gamePath: string) => Promise<DesktopSaveLocation>;
  useSaveFiles: <Operation extends keyof SaveOperations>(
    gamePath: string,
    folder: string,
    operation: Operation,
    ...args: SaveOperations[Operation]["args"]
  ) => Promise<SaveOperations[Operation]["result"]>;
  openExternal: (url: string) => Promise<void>;
  pickQspFile: () => Promise<DesktopQspFile | null>;
  pickQspLibrary: (root: string, directory: string) => Promise<string | null>;
  pickResourceFolder: () => Promise<DesktopFolder | null>;
  findResource: (root: string, key: string) => Promise<string | null>;
  readFile: (path: string) => Promise<ArrayBuffer>;
  releaseAccess: (access: number) => Promise<void>;
};

export const desktopChannels = {
  checkForUpdate: "qsp:check-for-update",
  copyText: "qsp:copy-text",
  setTitleBarColors: "qsp:set-title-bar-colors",
  getSaveLocation: "qsp:save-location",
  pickSaveFolder: "qsp:pick-save-folder",
  resetSaveFolder: "qsp:reset-save-folder",
  useSaveFiles: "qsp:use-save-files",
  openExternal: "qsp:open-external",
  pickQspFile: "qsp:pick-file",
  pickQspLibrary: "qsp:pick-library",
  pickResourceFolder: "qsp:pick-resource-folder",
  findResource: "qsp:find-resource",
  readFile: "qsp:read-file",
  releaseAccess: "qsp:release-access",
} as const;

export function resourceUrl(path: string): string {
  return `qsp-resource://file/${encodeURIComponent(path)}`;
}

export function resourcePathFromUrl(value: string): string {
  const url = new URL(value);
  if (
    url.protocol !== "qsp-resource:" ||
    url.host !== "file" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid resource URL.");
  }
  const path = decodeURIComponent(url.pathname.slice(1));
  if (!path) throw new Error("Missing resource path.");
  return path;
}
