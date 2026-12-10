import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { QspFiles } from "./qsp-files.ts";
import { SaveFolders } from "./save-folders.ts";

test("desktop save folders follow the opened path across game updates and app restarts", async (context) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "qspira-game-folders-")));
  context.after(() => rm(root, { recursive: true, force: true }));
  const config = join(root, "folders");
  const files = new QspFiles();
  const paths = [];
  for (const directory of ["first", "second"]) {
    const base = join(root, directory);
    await mkdir(base);
    const path = join(base, "story.qsp");
    await writeFile(path, "same initial bytes");
    const selected = await files.selectQspFile(path);
    await files.readFile(selected.path);
    paths.push(files.saveGamePath(selected.path));
  }
  const [first, second] = paths;
  const folders = new SaveFolders(config);
  await folders.set(first, root);
  assert.equal(await folders.get(second), null);
  await writeFile(first, "updated game");
  await files.readFile(first);
  const restored = new SaveFolders(config);
  assert.equal(await restored.get(files.saveGamePath(first)), root);
  await restored.set(second, root);
  await restored.set(first, null);
  const reset = new SaveFolders(config);
  assert.equal(await reset.get(first), null);
  assert.equal(await reset.get(second), root);
  assert.throws(() => files.saveGamePath(join(root, "unopened.qsp")));
  files.clear();
  assert.throws(() => files.saveGamePath(first));
});

test("independent instances preserve simultaneous folder choices and see each other's resets", async (context) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "qspira-shared-settings-")));
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "preferences");
  const first = new SaveFolders(directory);
  const second = new SaveFolders(directory);
  const gameA = join(root, "a.qsp");
  const gameB = join(root, "b.qsp");
  await Promise.all([first.set(gameA, root), second.set(gameB, directory)]);
  assert.equal(await first.get(gameB), directory);
  assert.equal(await second.get(gameA), root);
  await Promise.all([first.set(gameA, null), second.set(gameB, root)]);
  const reopened = new SaveFolders(directory);
  assert.equal(await reopened.get(gameA), null);
  assert.equal(await reopened.get(gameB), root);
  assert.equal(await second.get(gameA), null);
});
