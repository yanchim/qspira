import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";

import { QspCommandFeedback } from "../src/lib/qsp-command-feedback.ts";
import type { QspPrompt } from "../src/lib/qsp-dialog.ts";
import type { QspErrorData } from "../src/lib/qsp-engine/contracts.ts";
import { QspResources } from "../src/lib/qsp-resources.ts";
import { QspSaveSession } from "../src/lib/qsp-save-session.ts";
import { vite } from "./helpers/player-environment.ts";

test("engine callbacks preserve input mode and report missing restore libraries before resuming", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  let html = 1;
  const api = Object.assign(new EventEmitter(), { readVariable: () => html, id: "modern" });
  const prompts: QspPrompt[] = [];
  const warnings: string[] = [];
  const feedback: unknown[] = [];
  const notices: unknown[] = [];
  const command = new QspCommandFeedback((...result) => feedback.push(result));
  bindQspEvents({
    api,
    world: {
      resources: new QspResources(),
      saves: {
        recordLoadWarning(message: string) {
          warnings.push(message);
          return true;
        },
      },
    },
    command,
    refreshDisplay: () => html !== 0,
    events: {
      input: () => {},
      consumeConsole: () => false,
      dialog: (prompt: QspPrompt) => prompts.push(prompt),
      notify: (...args: unknown[]) => notices.push(args),
    },
  });
  api.emit("input", "<center>Question?<br>Mother &amp; Mum<br><br>Other</center>", () => {});
  html = 0;
  api.emit("input", "Keep <name> &amp; <br> as written", () => {});
  assert.deepEqual(prompts, [
    { kind: "input", text: "Question?\nMother & Mum\n\nOther", engine: "modern" },
    { kind: "input", text: "Keep <name> &amp; <br> as written", engine: "modern" },
  ]);
  let resumed = 0;
  api.emit("open_game", "mod/test.qsp", false, () => {
    assert.deepEqual(warnings, ["Library not found: mod/test.qsp"]);
    resumed++;
  });
  assert.equal(resumed, 1);
  assert.deepEqual(feedback, []);
  command.run(() => api.emit("open_game", "missing.qsp", false, () => resumed++));
  assert.equal(resumed, 2);
  assert.deepEqual(feedback, [[false, "Library not found: missing.qsp"]]);
  assert.deepEqual(notices, []);
});

test("script errors notify the player once and retain the QSP location", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  const api = new EventEmitter();
  const failure: Pick<QspErrorData, "description" | "location" | "line"> = {
    description: "Location not found!",
    location: "start",
    line: 2,
  };
  const feedback: unknown[] = [];
  const notices: unknown[] = [];
  const command = new QspCommandFeedback((...result) => feedback.push(result));
  bindQspEvents({
    api,
    command,
    world: { resources: new QspResources() },
    events: { input: () => {}, notify: (...args: unknown[]) => notices.push(args) },
  });
  api.emit("error", failure);
  const detail = "QSP error: Location not found! (start:2)";
  assert.deepEqual(notices, [["error", "Game script error", detail]]);
  command.run(() => api.emit("error", failure));
  assert.deepEqual(feedback, [[false, detail]]);
  assert.equal(notices.length, 1);
});

test("a library added after opening the game is found before the command resumes", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  const events: string[] = [];
  const bytes = new Uint8Array([1]).buffer;
  const api = Object.assign(new EventEmitter(), {
    openGame(data: ArrayBuffer, isNewGame: boolean) {
      assert.equal(data, bytes);
      assert.equal(isNewGame, false);
      events.push("open");
    },
  });
  const resources = new QspResources();
  resources.replace([], "/game");
  resources.enterWorld("Nested/story.qsp");
  bindQspEvents({
    api,
    world: { resources },
    command: new QspCommandFeedback(() => {}),
    current: () => true,
    async findResource(root: string, key: string) {
      assert.equal(root, "/game");
      assert.equal(key, "nested/mods/added.qsp");
      events.push("find");
      return "/game/Nested/Mods/Added.qsp";
    },
    async readResource(file: string) {
      assert.equal(file, "/game/Nested/Mods/Added.qsp");
      events.push("read");
      return bytes;
    },
    events: { input: () => {}, notify: (...args: string[]) => assert.fail(args.join(" ")) },
  });
  const completion = Promise.withResolvers<void>();
  api.emit("open_game", "Mods\\Added.qsp", false, () => {
    events.push("resume");
    completion.resolve();
  });
  await completion.promise;
  assert.deepEqual(events, ["find", "read", "open", "resume"]);
});

test("console save and load storage errors report failure before resuming the engine", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  const api = new EventEmitter();
  const feedback: unknown[] = [];
  const command = new QspCommandFeedback((...result) => feedback.push(result));
  const unavailable = async () => {
    throw new Error("Storage unavailable");
  };
  const saves = new QspSaveSession(
    "game",
    { readVariable: () => 0, saveGame: () => new Uint8Array([1]).buffer, loadSave: () => {} },
    { get: unavailable, put: unavailable },
    { showManager: () => {} },
  );
  bindQspEvents({
    api,
    command,
    world: { resources: new QspResources(), saves },
    current: () => true,
    events: { input: () => {} },
  });
  for (const event of ["save_game", "load_save"]) {
    const completion = Promise.withResolvers<void>();
    command.run(() => api.emit(event, "quick.sav", completion.resolve));
    await completion.promise;
  }
  assert.deepEqual(feedback, [
    [false, "Could not save game: Error: Storage unavailable"],
    [false, "Could not load save: Error: Storage unavailable"],
  ]);
});

test("library reads resume the engine and only affect their original resource folder", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  for (const replace of [false, true]) {
    for (const fail of [false, true]) {
      const events: string[] = [];
      const api = Object.assign(new EventEmitter(), { openGame: () => events.push("loaded") });
      const resources = new QspResources();
      resources.replace([["mod.qsp", "/old/mod.qsp"]], "/old");
      const started = Promise.withResolvers<void>();
      const read = Promise.withResolvers<ArrayBuffer>();
      const done = Promise.withResolvers<void>();
      bindQspEvents({
        api,
        world: { resources },
        current: () => true,
        command: new QspCommandFeedback(() => {}),
        events: { input() {}, notify: (_type: string, title: string) => events.push(title) },
        readResource() {
          started.resolve();
          return read.promise;
        },
      });
      api.emit("open_game", "mod.qsp", false, () => {
        events.push("resumed");
        done.resolve();
      });
      await started.promise;
      if (replace) resources.replace([], "/new");
      if (fail) read.reject(new Error("Read failed"));
      else read.resolve(new ArrayBuffer(1));
      await done.promise;
      assert.deepEqual(
        events,
        replace ? ["resumed"] : [fail ? "Could not open library" : "loaded", "resumed"],
      );
    }
  }
});
