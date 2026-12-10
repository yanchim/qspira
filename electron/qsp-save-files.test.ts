import assert from "node:assert/strict";
import {
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

import { QspSaveFiles } from "./qsp-save-files.ts";

const bytes = new TextEncoder();
const text = new TextDecoder();

async function folderFixture(context: TestContext) {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), "qspira-save-folder-")));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  return temporary;
}

test("folder saves support exclusive creation, overwrite, and deletion", async (context) => {
  const root = await folderFixture(context);
  const files = new QspSaveFiles(root);
  await files.prepare();
  assert.deepEqual(await readdir(root), []);
  assert.deepEqual(await files.list(), []);
  const [first, second] = await Promise.all([
    files.put("quick.sav", bytes.encode("first").buffer, false),
    files.put("quick.sav", bytes.encode("second").buffer, false),
  ]);
  assert.deepEqual([first, second].sort(), ["exists", "saved"]);
  const saved = await files.get("quick.sav");
  assert(saved);
  assert.deepEqual(await files.list(), [{ name: "quick.sav", updatedAt: saved.updatedAt }]);
  const path = join(root, "quick.sav");
  assert.equal(await readFile(path, "utf8"), first === "saved" ? "first" : "second");
  await files.put("quick.sav", bytes.encode("new").buffer, true);
  assert.equal(text.decode((await files.get("quick.sav"))?.data), "new");
  assert.deepEqual(await readdir(root), ["quick.sav"]);
  await files.delete("quick.sav");
  assert.equal(await files.get("quick.sav"), undefined);
});

test("the selected folder lists existing save files with their original names", async (context) => {
  const root = await folderFixture(context);
  const files = new QspSaveFiles(root);
  const name = "Моё сохранение.SAV";
  await writeFile(join(root, name), "old save");
  await writeFile(join(root, "story.qsp"), "game");
  const saved = await files.get(name);
  assert(saved);
  assert.equal(text.decode(saved.data), "old save");
  assert.deepEqual(await files.list(), [{ name, updatedAt: saved.updatedAt }]);
  assert.equal(await files.put(name, bytes.encode("keep original").buffer, false), "exists");
  assert.equal(await readFile(join(root, name), "utf8"), "old save");
});

test("virtual QSP save paths remain distinct and cannot select files outside the save store", async (context) => {
  const root = await folderFixture(context);
  const files = new QspSaveFiles(root);
  const slots = [
    "../quick.sav",
    "chapter1/quick",
    "chapter2/quick",
    "quick.sav",
    "nul.sav",
    "Сохранение.qsp-save",
  ];
  for (const name of slots) {
    await files.put(name, bytes.encode(name).buffer, false);
  }
  assert.deepEqual((await files.list()).map(({ name }) => name).sort(), [...slots].sort());
  for (const name of slots) {
    assert.equal(text.decode((await files.get(name))?.data), name);
  }
  assert.equal(
    (await readdir(root, { withFileTypes: true })).every((entry) => entry.isFile()),
    true,
  );

  const outside = join(await folderFixture(context), "outside.sav");
  const linked = join(root, "linked.sav");
  await writeFile(outside, "outside");
  await symlink(outside, linked);
  await assert.rejects(files.get("linked.sav"), /regular file/);
  await assert.rejects(files.delete("linked.sav"), /regular file/);
  assert.equal(await readFile(outside, "utf8"), "outside");
});

test("an unavailable selected folder stays unavailable until the directory returns", async (context) => {
  const root = await folderFixture(context);
  const moved = `${root}-moved`;
  context.after(() => rm(moved, { recursive: true, force: true }));
  const files = new QspSaveFiles(root);
  await files.put("quick.sav", bytes.encode("original").buffer, true);
  await rename(root, moved);
  await assert.rejects(files.list(), /unavailable/);
  await assert.rejects(files.put("quick.sav", bytes.encode("retry").buffer, true), /unavailable/);
  await rename(moved, root);
  assert.equal(text.decode((await files.get("quick.sav"))?.data), "original");
});

test("existing native and encoded names remain independently accessible", async (context) => {
  const root = await folderFixture(context);
  const files = new QspSaveFiles(root);
  const name = process.platform === "win32" ? ".local.sav" : "My:Save.sav";
  const data = bytes.encode("encoded").buffer;
  await files.put(name, data, false);
  const [encoded] = await readdir(root);
  assert.notEqual(encoded, name);
  await writeFile(join(root, name), "native");
  assert.deepEqual((await files.list()).map((s) => s.name).sort(), [name, encoded].sort());
  assert.equal(text.decode((await files.get(name))?.data), "native");
  assert.equal(text.decode((await files.get(encoded))?.data), "encoded");
  assert.equal(await files.put(name, data, false), "exists");
  await files.put(name, bytes.encode("changed").buffer, true);
  assert.equal(await readFile(join(root, name), "utf8"), "changed");
  await files.delete(encoded);
  await files.delete(name);
  assert.deepEqual(await files.list(), []);
});

test("deleting a selection keeps its physical filenames after a colliding alias changes", async (context) => {
  const root = await folderFixture(context);
  const files = new QspSaveFiles(root);
  const name = ".local.sav";
  await files.put(name, bytes.encode("encoded").buffer, false);
  await writeFile(join(root, name), "native");
  await writeFile(join(root, "keep.sav"), "unselected");
  const selected = (await files.list()).filter((entry) => entry.name !== "keep.sav");
  const native = selected.find((entry) => entry.name === name);
  const encoded = selected.find((entry) => entry.name !== name);
  assert(native && encoded);
  await files.delete(native.fileName ?? native.name);
  assert.equal((await files.list()).find((entry) => entry.name === name)?.fileName, encoded.name);
  await files.delete(encoded.fileName ?? encoded.name);
  assert.deepEqual(await readdir(root), ["keep.sav"]);
  await assert.rejects(files.delete("../outside.sav"), /Invalid save filename/);
  await assert.rejects(files.delete("keep.txt"), /Invalid save filename/);
});
