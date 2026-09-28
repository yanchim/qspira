import assert from "node:assert/strict";
import test from "node:test";

import { LatestRequest } from "../src/lib/latest-request.ts";
import { QspResources } from "../src/lib/qsp-resources.ts";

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
