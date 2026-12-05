import { resourceUrl } from "../shared/desktop.ts";
import type { QspListItem } from "./qsp-engine/contracts.ts";
import { parseQspMarkup } from "./qsp-markup.ts";
import { resourcePath } from "./qsp-resource-path.ts";
import { readQspVideoSources } from "./qsp-video-sources.ts";

export type ResourceFile = File | string;
export type ResourceEntries = Iterable<readonly [string, ResourceFile]>;
export type ResourcePaths = Pick<ReadonlySet<string>, "has" | "size">;

function folderScope(files: Map<string, ResourceFile>, directory = "", desktopRoot?: string) {
  const key = (path: string) => resourcePath(path, directory);
  return {
    files,
    directory,
    desktopRoot,
    key,
    size: files.size,
    has: (path: string) => files.has(key(path)),
  };
}

/** Owns resource handles. Rendering only reads URLs prepared by session events. */
export class QspResources {
  private scope = folderScope(new Map());
  private urls = new Map<string, string>();
  private requested = new Set<string>();
  private objectUrls: { create: (file: Blob) => string; revoke: (url: string) => void };
  constructor(objectUrls = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }) {
    this.objectUrls = objectUrls;
  }

  get(path: string) {
    return this.scope.files.get(this.scope.key(path));
  }
  get paths(): ResourcePaths {
    return this.scope;
  }
  get desktopRoot() {
    return this.scope.desktopRoot;
  }
  key(path: string) {
    return this.scope.key(path);
  }
  resolve = (path: string): string | undefined => this.urls.get(this.key(path));

  prepare(path: string) {
    const key = this.key(path);
    if (!key) return;
    this.requested.add(path);
    const file = this.scope.files.get(key);
    if (file && !this.urls.has(key))
      this.urls.set(
        key,
        typeof file === "string" ? resourceUrl(file) : this.objectUrls.create(file),
      );
  }

  prepareMarkup(html: string) {
    if (!html.includes("<")) return;
    const { body, images } = parseQspMarkup(html);
    for (const path of images) this.prepare(path);
    for (const video of body.querySelectorAll("video"))
      for (const { path } of readQspVideoSources(video)) this.prepare(path);
  }

  prepareList(items: QspListItem[]) {
    for (const { image, name, title } of items) {
      if (image) this.prepare(image);
      const label = title ?? name;
      if (label.includes("<")) this.prepareMarkup(label);
    }
  }

  replace(entries: ResourceEntries, desktopRoot?: string) {
    const files = new Map<string, ResourceFile>();
    for (const [path, file] of entries) {
      const key = resourcePath(path);
      if (key) files.set(key, file);
    }
    this.releaseUrls();
    this.scope = folderScope(files, "", desktopRoot);
    for (const path of this.requested) this.prepare(path);
  }

  private releaseUrls() {
    for (const url of this.urls.values()) if (url.startsWith("blob:")) this.objectUrls.revoke(url);
    this.urls.clear();
  }

  enterWorld(path: string, source = this.paths) {
    // A folder chosen during OPENQST already supplies the new resource root.
    if (source === this.scope) {
      const key = this.key(path);
      const directory = key.slice(0, Math.max(0, key.lastIndexOf("/")));
      if (this.scope.directory !== directory)
        this.scope = folderScope(this.scope.files, directory, this.scope.desktopRoot);
    }
    this.requested.clear();
    this.releaseUrls();
  }

  clear() {
    this.requested.clear();
    this.replace([]);
  }
}
