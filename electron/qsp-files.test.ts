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
  await mkdir(join(temporary, "game"));
  await mkdir(join(temporary, "resources"));
  await writeFile(join(temporary, "game", "story.qsp"), "story");
  await writeFile(join(temporary, "game", "old.wav"), "old");
  await writeFile(join(temporary, "resources", "sound.wav"), "sound");
  const files = new QspFiles();
  const game = await files.selectQspFile(join(temporary, "game", "story.qsp"));
  const folder = await files.selectFolder(join(temporary, "resources"));
  files.release(game.folder.access);
  assert.equal(files.qspDirectory, game.folder.root);
  assert.equal(new TextDecoder().decode(await files.readFile(game.path)), "story");
  await assert.rejects(files.readFile(join(game.folder.root, "old.wav")), /outside/);
  assert.equal(await files.findResource(game.folder.root, "old.wav"), null);
  assert.equal(await files.findResource(folder.root, "sound.wav"), join(folder.root, "sound.wav"));
});

test("releasing a rejected candidate does not affect a running game or a shared folder grant", async (context) => {
  const temporary = await mkdtemp(join(tmpdir(), "qspira-grants-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  await mkdir(join(temporary, "running"));
  await mkdir(join(temporary, "candidate"));
  await writeFile(join(temporary, "running", "running.qsp"), "running");
  await writeFile(join(temporary, "candidate", "candidate.qsp"), "candidate");
  await writeFile(join(temporary, "running", "sound.wav"), "sound");
  const files = new QspFiles();
  const running = await files.selectQspFile(join(temporary, "running", "running.qsp"));
  const candidate = await files.selectQspFile(join(temporary, "candidate", "candidate.qsp"));
  const shared = await files.selectFolder(running.folder.root);
  files.release(candidate.access);
  files.release(candidate.folder.access);
  assert.equal(await files.findResource(candidate.folder.root, "candidate.qsp"), null);
  assert.equal(
    await files.findResource(running.folder.root, "sound.wav"),
    join(running.folder.root, "sound.wav"),
  );
  files.release(running.folder.access);
  assert.equal(await files.findResource(shared.root, "sound.wav"), join(shared.root, "sound.wav"));
  files.release(shared.access);
  await assert.rejects(files.readFile(candidate.path), /outside/);
  await files.readFile(running.path);
  files.clear();
  await assert.rejects(files.readFile(running.path), /outside/);
});

test("a mod picker only accepts direct QSP files from the selected game's mod folder", async (context) => {
  const temporary = await mkdtemp(join(tmpdir(), "qspira-mod-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  const root = await realpath(temporary);
  const files = new QspFiles();
  await files.selectFolder(root);

  const directory = join(root, "Mod");
  await mkdir(join(directory, "nested"), { recursive: true });
  await writeFile(join(directory, "New Mod.QSP"), "mod");
  await writeFile(join(directory, "nested", "Another.qsp"), "mod");
  await writeFile(join(root, "other.qsp"), "game");
  await symlink(join(root, "other.qsp"), join(directory, "linked.qsp"));

  assert.equal(await files.findResourceDirectory(root, "mod"), directory);
  assert.equal(await files.selectQspLibrary(join(directory, "New Mod.QSP"), directory), "New Mod");
  await assert.rejects(files.selectQspLibrary(join(root, "other.qsp"), directory), /mod folder/);
  await assert.rejects(
    files.selectQspLibrary(join(directory, "nested", "Another.qsp"), directory),
    /mod folder/,
  );
  await assert.rejects(
    files.selectQspLibrary(join(directory, "linked.qsp"), directory),
    /mod folder/,
  );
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
