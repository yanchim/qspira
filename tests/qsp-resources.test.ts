import assert from "node:assert/strict";
import test from "node:test";

import { LatestRequest } from "../src/lib/latest-request.ts";
import { QspResources, type ResourcePaths } from "../src/lib/qsp-resources.ts";
import { resourceUrl } from "../src/shared/desktop.ts";

test("a new picker or game invalidates earlier resource scans", async () => {
  const requests = new LatestRequest();
  const first = requests.start();
  const second = requests.start();
  assert.equal(first(), false);
  assert.equal(second(), true);
  requests.cancel();
  assert.equal(second(), false);
});

test("render-time resource lookup is read-only and replacement releases old handles", () => {
  const created: Blob[] = [];
  const revoked: string[] = [];
  const resources = new QspResources({
    create: (file) => {
      created.push(file);
      return `blob:${created.length}`;
    },
    revoke: (url) => {
      revoked.push(url);
    },
  });
  const first = new File(["first"], "a.png");
  resources.replace([["images/a.png", first]]);
  assert.equal(resources.resolve("images/a.png"), undefined);
  assert.equal(created.length, 0);
  resources.prepare("Images/A.png");
  assert.equal(resources.resolve("images/a.png"), "blob:1");
  resources.resolve("images/a.png");
  resources.prepare("images/a.png");
  assert.equal(created.length, 1);
  resources.replace([["images/a.png", new File(["second"], "a.png")]]);
  assert.deepEqual(revoked, ["blob:1"]);
  assert.equal(resources.resolve("images/a.png"), "blob:2");
  resources.clear();
  resources.clear();
  assert.deepEqual(revoked, ["blob:1", "blob:2"]);
  assert.equal(resources.resolve("images/a.png"), undefined);
});

test("missing resources become available after folder replacement without renderer allocation", () => {
  const resources = new QspResources();
  resources.prepare("images/a.png");
  assert.equal(resources.resolve("images/a.png"), undefined);
  resources.replace([["images/a.png", "/game/images/a.png"]]);
  assert.match(resources.resolve("images/a.png")!, /^qsp-resource:/);
});

test("replacing a folder restores indexed media without looking up past scenes on disk", async () => {
  const lookups: string[] = [];
  const resources = new QspResources(undefined, {
    async find(_root, key) {
      lookups.push(key);
      return "/new/" + key;
    },
    changed() {},
  });
  const paths = Array.from({ length: 1000 }, (_, index) => `scene/${index}.png`);
  resources.replace(
    paths.map((path) => [path, "/old/" + path]),
    "/old",
  );
  for (const path of paths) resources.prepare(path);
  resources.replace([["scene/0.png", "/new/scene/0.png"]], "/new");
  assert.equal(resources.resolve("scene/0.png"), resourceUrl("/new/scene/0.png"));
  assert.deepEqual(lookups, []);
  assert.equal(resources.resolve("scene/1.png"), undefined);
  await resources.prepare("scene/1.png");
  assert.deepEqual(lookups, ["scene/1.png"]);
});

test("resource paths stay stable for the lifetime of each folder selection", () => {
  const resources = new QspResources();
  resources.replace([["Images/A.png", "/first/a.png"]]);
  const first = resources.paths;
  assert.equal(resources.paths, first);
  resources.replace([["Images/B.png", "/second/b.png"]]);
  const second = resources.paths;
  assert.notEqual(first, second);
  resources.clear();
  assert.ok(first.has("images/a.png"));
  assert.equal(first.has("images/b.png"), false);
  assert.ok(second.has("images/b.png"));
  assert.equal(resources.paths.size, 0);
});

test("a new world forgets previous requests even when it reuses the selected resource folder", () => {
  const revoked: string[] = [];
  const resources = new QspResources({
    create: (file) => "blob:" + (file as File).name,
    revoke: (url) => revoked.push(url),
  });
  const entries = [["shared.png", new File([], "shared.png")]] as const;
  resources.replace(entries);
  resources.prepare("shared.png");
  resources.prepare("missing.png");
  const firstPaths = resources.paths;
  resources.enterWorld("B.qsp");
  assert.equal(resources.paths, firstPaths);
  assert.deepEqual(revoked, ["blob:shared.png"]);
  assert.equal(resources.resolve("shared.png"), undefined);
  resources.replace([...entries, ["missing.png", "/other/missing.png"]]);
  assert.equal(resources.resolve("shared.png"), undefined);
  assert.equal(resources.resolve("missing.png"), undefined);
  resources.prepare("shared.png");
  assert.equal(resources.resolve("shared.png"), "blob:shared.png");
});

test("world-relative resources follow nested OPENQST, including shared files inside the picked root", () => {
  const resources = new QspResources();
  resources.replace([
    ["poster.png", "/root/poster.png"],
    ["chapters/Poster.png", "/root/chapters/Poster.png"],
    ["chapters/B.qsp", "/root/chapters/B.qsp"],
    ["chapters/lib.qsp", "/root/chapters/lib.qsp"],
  ]);
  const root = resources.paths;
  resources.enterWorld("Chapters\\B.qsp");
  const chapter = resources.paths;
  assert.notEqual(root, chapter);
  assert.equal(chapter.has("./LIB.qsp"), true);
  assert.equal(root.has("lib.qsp"), false);
  assert.equal(resources.get("poster.png"), "/root/chapters/Poster.png");
  assert.equal(resources.get("../poster.png"), "/root/poster.png");
  assert.equal(resources.get("../../poster.png"), undefined);
  resources.prepare("poster.png");
  resources.replace([["poster.png", "/custom/poster.png"]]);
  assert.equal(resources.get("poster.png"), "/custom/poster.png");
  assert.match(resources.resolve("poster.png")!, /custom/);
  assert.equal(chapter.has("lib.qsp"), true);
});

test("directory browsing preserves filenames and follows the current game's resource scope", () => {
  const resources = new QspResources();
  resources.replace([
    ["mod/Root.qsp", new File([], "Root.qsp")],
    ["chapters/mod/New Mod.QSP", new File([], "New Mod.QSP")],
    ["chapters/mod/nested/Other.qsp", new File([], "Other.qsp")],
    ["chapters/mods/Different.qsp", new File([], "Different.qsp")],
  ]);
  assert.deepEqual(resources.fileNamesIn("mod"), ["Root.qsp"]);
  resources.enterWorld("chapters/Story.qsp");
  assert.deepEqual(resources.fileNamesIn("mod"), ["New Mod.QSP"]);
});

test("late media uses one lookup per normalized path and ignores a retired folder", async () => {
  const found = Promise.withResolvers<string | null>();
  const stale = Promise.withResolvers<string | null>();
  const changes: ResourcePaths[] = [];
  const keys: string[] = [];
  const resources = new QspResources(undefined, {
    find(root, key) {
      assert.equal(root, "/game");
      keys.push(key);
      return keys.length === 1 ? found.promise : stale.promise;
    },
    changed: (paths) => changes.push(paths),
  });
  resources.replace([], "/game");
  resources.enterWorld("Chapter/Story.qsp");
  const pending = resources.prepare("Mod\\Intro.webm");
  assert.equal(resources.prepare("./mod/intro.webm"), pending);
  found.resolve("/game/Chapter/Mod/Intro.webm");
  assert.equal(await pending, resources.resolve("mod/intro.webm"));
  assert.match(resources.resolve("mod/intro.webm")!, /Intro\.webm$/);
  assert.ok(changes[0].has("Mod/intro.webm"));
  assert.equal(changes[0].size, 1);
  assert.equal(resources.prepare("mod/intro.webm"), resources.resolve("mod/intro.webm"));
  const old = resources.prepare("outro.jpg");
  resources.enterWorld("other.qsp");
  stale.resolve("/game/Chapter/outro.jpg");
  assert.equal(await old, undefined);
  assert.equal(resources.resolve("outro.jpg"), undefined);
  assert.equal(changes.length, 1);
  assert.deepEqual(keys, ["chapter/mod/intro.webm", "chapter/outro.jpg"]);
});

test("a mod install refreshes pending media for both existing and new callers", async () => {
  for (const staleFirst of [true, false]) {
    const before = Promise.withResolvers<string | null>();
    const after = Promise.withResolvers<string | null>();
    let requests = 0;
    const changes: ResourcePaths[] = [];
    const resources = new QspResources(undefined, {
      find: () => (++requests === 1 ? before.promise : after.promise),
      changed: (paths) => changes.push(paths),
    });
    resources.replace([], "/game");
    const waiting = resources.prepare("illustration.png");
    resources.libraryLoaded();
    const refreshed = resources.prepare("Illustration.png");
    assert.equal(requests, 2);
    if (staleFirst) before.resolve(null);
    after.resolve("/game/Illustration.png");
    const url = await refreshed;
    if (!staleFirst) before.resolve(null);
    assert.match(url!, /Illustration\.png$/);
    assert.equal(await waiting, url);
    assert.equal(resources.resolve("illustration.png"), url);
    assert.equal(changes.length, 1);
    assert.equal(requests, 2);
  }
});
