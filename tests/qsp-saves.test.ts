import assert from "node:assert/strict";
import test from "node:test";

import { saveName, savePath } from "../src/lib/qsp-saves.ts";

test("exports and imports use portable file names", () => {
  assert.equal(saveName("quicksave.sav"), "quicksave.sav");
  assert.equal(saveName("saves\\quicksave.sav"), "quicksave.sav");
  assert.equal(saveName("../saves/quick"), "quick.sav");
  assert.equal(saveName("Сохранение.qsp-save"), "Сохранение.qsp-save");
  assert.equal(saveName(""), "Save.sav");
});

test("library keys preserve distinct script directories and existing root saves", () => {
  assert.equal(savePath("quicksave.sav"), "quicksave.sav");
  assert.equal(savePath("chapter1\\.\\temp\\..\\quick"), "chapter1/quick");
  assert.equal(savePath("chapter1/quick.sav"), "chapter1/quick.sav");
  assert.equal(savePath("chapter2/quick.sav"), "chapter2/quick.sav");
  assert.equal(savePath("../saves/Quick.SAV"), "../saves/Quick.SAV");
  assert.equal(saveName(savePath("chapter1/quick.sav")), "quick.sav");
});
