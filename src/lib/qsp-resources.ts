import { resourceUrl } from "../shared/desktop.ts";
import type { QspListItem } from "./qsp-engine/contracts.ts";
import { parseQspMarkup } from "./qsp-markup.ts";
import { resourcePath } from "./qsp-resource-path.ts";
import { readQspVideoSources } from "./qsp-video-sources.ts";

export type ResourceFile = File | string;
export type ResourceEntries = Iterable<readonly [string, ResourceFile]>;
export type ResourcePaths = Pick<ReadonlySet<string>, "has" | "size">;
export type FindResource = (root: string, key: string) => Promise<string | null>;
type MediaDiscovery = { find: FindResource; changed: (paths: ResourcePaths) => void };
export type ResourceFolder = {
  entries: ResourceEntries;
  desktopRoot?: string;
  release?: () => void;
};

function folderScope(files: Map<string, ResourceFile>, directory = "", desktopRoot?: string) {
  const key = (path: string) => resourcePath(path, directory);
  return {
    files,
    directory,
    desktopRoot,
    key,
    get size() {
      return files.size;
    },
    has: (path: string) => files.has(key(path)),
  };
}

/** Owns resource handles. Rendering only reads URLs prepared by session events. */
export class QspResources {
  private scope = folderScope(new Map());
  private urls = new Map<string, string>();
  private requested = new Set<string>();
  private lookups = new Map<string, Promise<string | undefined>>();
  private missedAt = new Map<string, number>();
  private releaseFolder?: () => void;
  private readonly objectUrls: { create: (file: Blob) => string; revoke: (url: string) => void };
  private readonly discovery?: MediaDiscovery;
  constructor(
    objectUrls = { create: URL.createObjectURL, revoke: URL.revokeObjectURL },
    discovery?: MediaDiscovery,
  ) {
    this.objectUrls = objectUrls;
    this.discovery = discovery;
  }

  get(path: string) {
    return this.scope.files.get(this.scope.key(path));
  }

  fileNamesIn(directory: string): string[] {
    const key = this.scope.key(directory);
    if (!key) return [];
    const prefix = `${key}/`;
    const names: string[] = [];
    for (const [path, file] of this.scope.files) {
      if (!path.startsWith(prefix) || path.indexOf("/", prefix.length) >= 0) continue;
      names.push(typeof file === "string" ? file.split(/[\\/]/).at(-1)! : file.name);
    }
    return names;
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

  prepare(path: string): string | undefined | Promise<string | undefined> {
    const key = this.key(path);
    if (!key) return;
    this.requested.add(path);
    const cached = this.urls.get(key);
    if (cached) return cached;
    const file = this.scope.files.get(key);
    if (file) {
      const url = typeof file === "string" ? resourceUrl(file) : this.objectUrls.create(file);
      this.urls.set(key, url);
      return url;
    }
    const { desktopRoot } = this.scope;
    if (!desktopRoot || !this.discovery) return;
    const lookups = this.lookups;
    const pending = lookups.get(key);
    if (pending) return pending;
    // A timer can request the same absent image on every tick. Allow later requests to retry.
    const missed = this.missedAt.get(key);
    if (missed !== undefined && performance.now() - missed < 2000) return;
    const lookup = this.discovery
      .find(desktopRoot, key)
      .catch(() => null)
      .then((found) => {
        if (lookups !== this.lookups) return;
        // A library was loaded while this lookup was in flight. Share the new result
        // with callers already waiting for this path, including a pending PLAY.
        if (lookups.get(key) !== lookup) return this.prepare(path);
        lookups.delete(key);
        if (!found) {
          this.missedAt.set(key, performance.now());
          return;
        }
        this.missedAt.delete(key);
        this.scope.files.set(key, found);
        const url = resourceUrl(found);
        this.urls.set(key, url);
        const { has, size } = this.scope;
        this.discovery?.changed({ has, size });
        return url;
      });
    lookups.set(key, lookup);
    return lookup;
  }

  libraryLoaded() {
    this.lookups.clear();
    this.missedAt.clear();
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

  replace(entries: ResourceEntries, desktopRoot?: string, release?: () => void) {
    const files = new Map<string, ResourceFile>();
    for (const [path, file] of entries) {
      const key = resourcePath(path);
      if (key) files.set(key, file);
    }
    this.releaseUrls();
    this.releaseFolder?.();
    this.releaseFolder = release;
    this.scope = folderScope(files, "", desktopRoot);
    // The freshly scanned index already tells us which previously used files exist.
    // Later game requests can still discover files added after this scan.
    for (const path of this.requested) {
      if (this.scope.has(path)) this.prepare(path);
    }
  }

  private releaseUrls() {
    this.lookups = new Map();
    this.missedAt.clear();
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
