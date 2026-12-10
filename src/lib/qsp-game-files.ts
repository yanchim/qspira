import type { DesktopApi, DesktopFolder, DesktopQspFile } from "../shared/desktop";
import type { QspGameSource } from "./qsp-player-runtime";
import type { ResourceFile, ResourceFolder } from "./qsp-resources";

function releaseAccess(api: DesktopApi, access: number) {
  return () => {
    void api.releaseAccess(access).catch((error: unknown) => {
      console.error("Could not release QSP file access", error);
    });
  };
}

export function nativeFolder(api: DesktopApi, folder: DesktopFolder): ResourceFolder {
  const prefix = folder.root.endsWith("/") ? folder.root : `${folder.root}/`;
  function* entries() {
    for (const path of folder.resources) yield [path, prefix + path] as const;
  }
  return {
    entries: entries(),
    desktopRoot: folder.root,
    release: releaseAccess(api, folder.access),
  };
}

export function nativeGame(api: DesktopApi, file: DesktopQspFile): QspGameSource {
  return {
    name: file.name,
    desktopPath: file.path,
    read: () => api.readFile(file.path),
    folder: nativeFolder(api, file.folder),
    release: releaseAccess(api, file.access),
  };
}

export function readResource(api: DesktopApi | undefined, file: ResourceFile) {
  if (typeof file !== "string") return file.arrayBuffer();
  if (!api) return Promise.reject(new Error("Desktop file access is unavailable."));
  return api.readFile(file);
}
