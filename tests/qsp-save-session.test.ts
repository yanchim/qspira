import assert from "node:assert/strict";
import test from "node:test";

import { QspSaveSession } from "../src/lib/qsp-save-session.ts";
import type { QspSave } from "../src/lib/qsp-saves.ts";

const entry: QspSave = {
  game: "game-a",
  name: "quick.sav",
  updatedAt: 1,
  data: new ArrayBuffer(8),
};
function setup() {
  const events: unknown[] = [];
  const notices: unknown[] = [];
  const prompts: (() => void)[] = [];
  const engine = {
    readVariable: () => 0,
    saveGame: () => entry.data,
    loadSave: (_data: ArrayBuffer) => {
      events.push("engine.load");
    },
  };
  const store = {
    get: async (_game: string, _name: string): Promise<QspSave | undefined> => entry,
    put: async (...args: unknown[]) => {
      events.push(args);
    },
  };
  const session = new QspSaveSession("game-a", engine, store, {
    status: (value) => events.push(value),
    notify: (...args) => notices.push(args),
    showManager: (mode, done) => {
      events.push(mode);
      prompts.push(done);
    },
  });
  return { session, engine, store, events, notices, prompts };
}

test("restore warnings retain missing libraries and script locations for this load only", async () => {
  const { session, engine, events, notices } = setup();
  const library = "Library not found: mod/test.qsp";
  const script = "QSP error: Location not found! (after_restore:3)";
  engine.loadSave = () => {
    session.recordLoadWarning(library);
    session.recordLoadWarning(library);
    session.recordError(script);
  };
  await session.load(entry);
  const title = "Loaded quick.sav with warnings";
  const detail = `${library}\n${script}`;
  assert.deepEqual(events, [`${title}. ${detail}`]);
  assert.deepEqual(notices, [["warning", title, detail]]);
  engine.loadSave = () => {};
  await session.load(entry);
  assert.deepEqual(notices.at(-1), ["success", "Game loaded", entry.name]);
});

test("nested restore warnings reach the enclosing load without duplicate notifications", async () => {
  const { session, engine, notices } = setup();
  engine.loadSave = async () => {
    engine.loadSave = () => session.recordLoadWarning("Library not found: nested.qsp");
    await session.load({ ...entry, name: "inner.sav" });
  };
  await session.onLoad(entry.name, () => {});
  assert.deepEqual(notices, [
    ["warning", "Loaded quick.sav with warnings", "inner.sav: Library not found: nested.qsp"],
  ]);
});

test("save completion cannot resume a disposed engine or overwrite a new game's status", async () => {
  const { session, store, events } = setup();
  const write = Promise.withResolvers<void>();
  store.put = () => write.promise;
  let completed = 0;
  const pending = session.onSave("quick.sav", () => completed++);
  session.dispose();
  write.resolve();
  await pending;
  assert.equal(completed, 0);
  assert.deepEqual(events, []);
});

test("late reads cannot load into a disposed game session", async () => {
  const { session, store, events } = setup();
  const read = Promise.withResolvers<QspSave>();
  store.get = () => read.promise;
  let completed = 0;
  const pending = session.onLoad("quick.sav", () => completed++);
  session.dispose();
  read.resolve(entry);
  await pending;
  assert.equal(completed, 0);
  assert.deepEqual(events, []);
});

test("a load requested by the saved game's startup hook releases both scripts", async () => {
  const { session, engine } = setup();
  const resumed: string[] = [];
  engine.loadSave = async () => {
    engine.loadSave = () => {};
    await session.onLoad("inner.sav", () => resumed.push("inner"));
  };
  await session.onLoad("outer.sav", () => resumed.push("outer"));
  assert.deepEqual(resumed, ["inner", "outer"]);
});

test("closing a missing-save request only resumes its own callback once", async () => {
  const { session, store, prompts, events } = setup();
  store.get = async () => undefined;
  let completed = 0;
  await session.onLoad("quick.sav", () => completed++);
  prompts[0]();
  prompts[0]();
  assert.equal(completed, 1);
  assert.ok(!events.includes("engine.load"));
});

test("nested save and load prompts resume in order, including two requests of the same kind", async () => {
  const { session, prompts } = setup();
  const resumed: number[] = [];
  await session.onLoad("", () => resumed.push(1));
  await session.onLoad("", () => resumed.push(2));
  await session.onSave("", () => resumed.push(3));
  prompts[0]();
  prompts[2]();
  prompts[2]();
  prompts[1]();
  prompts[0]();
  assert.deepEqual(resumed, [3, 2, 1]);
});

test("storage failures finish named requests and report a failure", async () => {
  const { session, store, events } = setup();
  store.put = async () => {
    throw new Error("Disk full");
  };
  let completed = 0;
  await session.onSave("quick.sav", () => completed++);
  assert.equal(completed, 1);
  assert.match(String(events[0]), /Could not save game:.*Disk full/);
});

test("engine save errors never write a misleading valid-looking save", async () => {
  const { session, engine, events } = setup();
  engine.saveGame = () => {
    session.recordError("Save hook failed");
    return entry.data;
  };
  await assert.rejects(session.save("quick.sav", true), /could not create a save/);
  assert.deepEqual(events, []);
});

test("missing named saves keep the callback pending until the manager closes", async () => {
  const { session, store, events, prompts } = setup();
  store.get = async () => undefined;
  let completed = 0;
  await session.onLoad("missing.sav", () => completed++);
  assert.equal(completed, 0);
  assert.equal(events.at(-1), "load");
  prompts[0]();
  assert.equal(completed, 1);
});

test("a save from another game is rejected before it reaches the engine", async () => {
  const { session, events } = setup();
  await assert.rejects(() => session.load({ ...entry, game: "game-b" }), /matching game/);
  assert.deepEqual(events, []);
});

test("cross-build loads require an explicit selection from the same engine and do not rewrite the save", async () => {
  const { session, events } = setup();
  await assert.rejects(session.load({ ...entry, game: "game-b:modern" }, true), /matching game/);
  await session.load({ ...entry, game: "game-b" }, true);
  assert.deepEqual(events, ["engine.load", "Loaded quick.sav."]);
});

test("NOSAVE blocks manual saves but permits both forms of script SAVEGAME", async () => {
  const { session, engine, events, prompts } = setup();
  engine.readVariable = () => 1;
  await assert.rejects(session.save(entry.name, false), /Manual saving/);
  assert.deepEqual(events, []);
  let completed = 0;
  await session.onSave(entry.name, () => completed++);
  await session.onSave("", () => completed++);
  await session.save("script.sav", false);
  prompts[0]();
  assert.equal(completed, 2);
  assert.equal(events.filter(Array.isArray).length, 2);
});

test("save and load notifications are emitted only after successful operations", async () => {
  const notices: unknown[] = [];
  let rejectSave = false;
  const session = new QspSaveSession(
    "game-a",
    {
      readVariable: () => 0,
      saveGame: () => entry.data,
      loadSave: () => {},
    },
    {
      get: async () => entry,
      put: async () => {
        if (rejectSave) throw new Error("Storage unavailable");
      },
    },
    {
      status: () => {},
      showManager: () => {},
      notify: (...args) => notices.push(args),
    },
  );
  await session.save("first.sav", false);
  await session.load(entry);
  assert.deepEqual(notices, [
    ["success", "Game saved", "first.sav"],
    ["success", "Game loaded", "quick.sav"],
  ]);
  rejectSave = true;
  await session.onSave("failed.sav", () => {});
  assert.equal(notices.length, 3);
  assert.deepEqual(notices[2], ["error", "Could not save game", "Error: Storage unavailable"]);
});

test("async load failure never emits a success notification", async () => {
  const events: unknown[] = [];
  const session = new QspSaveSession(
    "game-a",
    {
      readVariable: () => 0,
      saveGame: async () => entry.data,
      loadSave: async () => {
        throw new Error("Invalid save");
      },
    },
    { get: async () => entry, put: async () => {} },
    {
      status: (value) => events.push(value),
      showManager: () => {},
      notify: (...args) => events.push(args),
    },
  );
  await assert.rejects(session.load(entry), /Invalid save/);
  assert.deepEqual(events, []);
});

test("OPENQST during a script-requested restore finishes its callback without notifying the new world", async () => {
  const { session, engine, events } = setup();
  let resumed = 0;
  engine.loadSave = () => session.replaceWorld();
  await session.onLoad("quick.sav", () => resumed++);
  assert.equal(resumed, 1);
  assert.deepEqual(events, []);
  await assert.rejects(session.save("quick.sav", true), /session has ended/);
});
