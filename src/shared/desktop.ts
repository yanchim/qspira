export type DesktopFolder = {
  root: string;
  resources: string[];
};

export type DesktopQspFile = {
  name: string;
  path: string;
  folder: DesktopFolder;
};

export type DesktopApi = {
  getSaveDirectory: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;
  pickQspFile: () => Promise<DesktopQspFile | null>;
  pickResourceFolder: () => Promise<DesktopFolder | null>;
  findResource: (root: string, key: string) => Promise<string | null>;
  readFile: (path: string) => Promise<ArrayBuffer>;
};

export const desktopChannels = {
  getSaveDirectory: "qsp:save-directory",
  openExternal: "qsp:open-external",
  pickQspFile: "qsp:pick-file",
  pickResourceFolder: "qsp:pick-resource-folder",
  findResource: "qsp:find-resource",
  readFile: "qsp:read-file",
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
