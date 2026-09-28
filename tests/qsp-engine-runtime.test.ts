import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { adaptQspEngine, type RawQspEngine } from "../src/lib/qsp-engine/adapter.ts";
import {
  inputLimits,
  inputLength,
  QspPanel,
  type EngineId,
  type QspErrorData,
} from "../src/lib/qsp-engine/contracts.ts";
import { openQspWorld, restartQspGame } from "../src/lib/qsp-startup.ts";

// The binary fixture was compiled from engine-smoke.qsrc with @qsp/converters 2.0.0.
const bytes = await readFile(new URL("./fixtures/engine-smoke.qsp", import.meta.url));
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

for (const id of ["legacy", "modern"] as const satisfies readonly EngineId[]) {
  test(`${id} real WASM: awaited prompts, WAIT, save callbacks, load callbacks, panel IDs`, async (context) => {
    // The legacy SDK logs every event in Node; assertions cover its event output.
    context.mock.method(console, "log", () => {});
    const name = id === "legacy" ? "@qsp/engine-legacy" : "@qsp/engine-modern";
    const { initQspEngine } = await import(name);
    const wasm = await readFile(new URL(import.meta.resolve(`${name}/qsp-engine.wasm`)));
    const create = async () => {
      const engine = await initQspEngine(wasm);
      return {
        raw: engine as RawQspEngine,
        cleanup: () => (id === "legacy" ? engine._cleanup() : engine.dispose()),
      };
    };
    const { raw, cleanup } = await create();
    const api = adaptQspEngine(raw, id, cleanup, undefined, undefined, create);
    const errors: QspErrorData[] = [];
    let main = "",
      saved: ArrayBuffer | null = null;
    const panels = new Map<number, boolean>();
    api.on("main_changed", (text) => {
      main = text;
    });
    api.on("error", (error) => {
      errors.push(error);
    });
    api.on("panel_visibility", (panel, shown) => {
      panels.set(panel, shown);
    });
    api.on("version", (_kind, respond) => respond("Qspira"));
    api.on("close_file", (_path, ready) => ready());
    const libraries: string[] = [];
    api.on("open_game", (path, isNew, done) => {
      libraries.push(path);
      setTimeout(() => void api.openGame(data, isNew).then(done), 1);
    });
    let response = "Ada";
    api.on("input", (_message, respond) => {
      setTimeout(() => respond(response), 2);
    });
    api.on("wait", (_ms, done) => {
      setTimeout(done, 2);
    });
    api.on("save_game", (_path, done) => {
      void api.saveGame().then((value) => {
        saved = value;
        done();
      });
    });
    let loadError: unknown;
    api.on("load_save", (_path, done) => {
      assert(saved);
      void api.loadSave(saved).then(done, (error: unknown) => {
        loadError = error;
        done();
      });
    });
    async function choose(index: number) {
      await api.selectAction(index);
      await api.execSelectedAction();
    }
    try {
      await openQspWorld(api, data);
      await restartQspGame(api);
      assert.equal(api.version(), id === "legacy" ? "5.9.0" : "5.9.6");
      assert.equal(api.readVariable("usehtml"), 1);
      await choose(0);
      assert.match(main, /Hello Ada/);
      const limit = inputLimits[id];
      response = id === "legacy" ? "🍐".repeat(limit) : "🍐".repeat(Math.floor(limit / 2)) + "a";
      assert.equal(inputLength(id, response), limit);
      await api.execCode("$capacity = input('Capacity')");
      assert.equal(api.readVariable("$capacity"), response);
      const accepted = response;
      response += "b";
      await api.execCode("$capacity = input('Capacity')");
      assert.equal(api.readVariable("$capacity"), accepted);
      await choose(1);
      assert.match(main, /Wait complete/);
      await api.execCode("inclib 'fixture.qsp' & marker = 7");
      await choose(2);
      assert(saved && saved.byteLength > 0);
      for (let i = 0; i < 2; i++) {
        await api.execCode("marker = 8");
        await choose(3);
        assert.equal(loadError, undefined);
        assert.equal(api.readVariable("marker"), 7);
        assert.doesNotMatch(main, /Named load finished/);
      }
      assert.deepEqual(libraries, ["fixture.qsp", "fixture.qsp", "fixture.qsp"]);
      assert.match(main, /Hello Ada/);
      assert.equal(api.busy, false);
      await choose(5);
      assert.equal(panels.get(QspPanel.STAT), false);
      await choose(6);
      assert.equal(panels.get(QspPanel.ACTS), false);
      assert.deepEqual(errors, []);
      saved = new TextEncoder().encode("Not a save file").buffer;
      await assert.rejects(api.loadSave(saved), /rejected this save file/);
      assert.equal(api.readVariable("marker"), 7);
      await api.execCode("opengame 'quick.sav' & marker += 1");
      assert.ok(loadError instanceof Error && /rejected this save file/.test(loadError.message));
      assert.equal(api.readVariable("marker"), 8);
      assert.equal(api.busy, false);
    } finally {
      api.dispose();
    }
  });
}
