import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { resourcePathFromUrl, resourceUrl } from "../src/shared/desktop.ts";
import { QspFiles } from "./qsp-files.ts";

test("opening a QSP grants its directory and discovers nested resources", async (context) => {
  const temporary = await mkdtemp(join(tmpdir(), "qspira-files-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  const root = await realpath(temporary);
  await mkdir(join(root, "images"));
  await writeFile(join(root, "story.QSP"), Uint8Array.of(1, 2, 3));
  await writeFile(join(root, "images", "portrait #1%.jpg"), "image");
  const files = new QspFiles();
  await assert.rejects(files.readFile(join(root, "story.QSP")), /outside/);

  const selected = await files.selectQspFile(join(root, "story.QSP"));
  assert.equal(selected.name, "story.QSP");
  assert.equal(selected.folder.root, root);
  assert.equal(files.qspDirectory, root);
  assert.deepEqual(selected.folder.resources.sort(), ["images/portrait #1%.jpg", "story.QSP"]);
  assert.deepEqual(new Uint8Array(await files.readFile(selected.path)), Uint8Array.of(1, 2, 3));
  await assert.rejects(files.selectQspFile(join(root, "images", "portrait #1%.jpg")), /\.qsp/);

  await writeFile(join(root, "images", "Added.QSP"), "mod");
  assert.equal(
    await files.findResource(root, "images/added.qsp"),
    join(root, "images", "Added.QSP"),
  );
  assert.equal(await files.findResource(root, "images/missing.qsp"), null);
});

test("file access rejects traversal, sibling directories, and escaping symlinks", async (context) => {
  const temporary = await mkdtemp(join(tmpdir(), "qspira-scope-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  const root = await realpath(temporary);
  const selected = join(root, "game");
  const outside = join(root, "game-backup");
  await mkdir(selected);
  await mkdir(outside);
  await writeFile(join(outside, "private.txt"), "private");
  await symlink(outside, join(selected, "escape"), "dir");
  const files = new QspFiles();
  const folder = await files.selectFolder(selected);
  assert.equal(folder.resources.length, 0);
  assert.equal(await files.findResource(selected, "escape/private.txt"), null);
  assert.equal(await files.findResource(selected, "../game-backup/private.txt"), null);
  assert.equal(await files.findResource(outside, "private.txt"), null);
  await assert.rejects(files.readFile(join(outside, "private.txt")), /outside/);
  await assert.rejects(
    files.readFile(join(selected, "..", "game-backup", "private.txt")),
    /outside/,
  );
  await assert.rejects(files.readFile(join(selected, "escape", "private.txt")), /outside/);
  await assert.rejects(files.readFile(selected), /outside/);
  await assert.rejects(files.readFile("relative.qsp"), /Invalid/);
  await assert.rejects(files.resolveFile(null), /Invalid/);
});

test("changing the resource folder preserves access to the open QSP", async (context) => {
  const temporary = await mkdtemp(join(tmpdir(), "qspira-resources-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  await mkdir(join(temporary, "resources"));
  await writeFile(join(temporary, "story.qsp"), "story");
  await writeFile(join(temporary, "resources", "sound.wav"), "sound");
  const files = new QspFiles();
  const game = await files.selectQspFile(join(temporary, "story.qsp"));
  await files.selectFolder(join(temporary, "resources"));
  assert.equal(files.qspDirectory, game.folder.root);
  assert.equal(new TextDecoder().decode(await files.readFile(game.path)), "story");
});

test("resource URLs preserve Unicode and reserved characters in native paths", () => {
  for (const path of ["/games/История/images/a #1%?.jpg", "C:\\Games\\Story\\video #1%.mp4"]) {
    assert.equal(resourcePathFromUrl(resourceUrl(path)), path);
  }
  for (const url of [
    "file:///etc/passwd",
    "qsp-resource://other/foo",
    "qsp-resource://file/",
    "qsp-resource://file/%ZZ",
  ]) {
    assert.throws(() => resourcePathFromUrl(url));
  }
});
