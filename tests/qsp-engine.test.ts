import assert from "node:assert/strict";
import test from "node:test";

import {
  adaptQspEngine,
  type QspInstance,
  type RawQspEngine,
} from "../src/lib/qsp-engine/adapter.ts";
import { QspPanel, type QspEvents } from "../src/lib/qsp-engine/contracts.ts";
import { selectEngine } from "../src/lib/qsp-engine/selection.ts";

function mockEngine(id: "legacy" | "modern") {
  const handlers = new Map<keyof QspEvents, (...args: unknown[]) => void>();
  const reads: string[] = [];
  const raw: RawQspEngine = {
    on: (event, listener) => {
      handlers.set(event, listener as (...args: unknown[]) => void);
    },
    off: (event) => {
      handlers.delete(event);
    },
    version: () => (id === "legacy" ? "5.9.0" : "5.9.6"),
    readVariableSize: () => 0,
    readVariable: (name) => {
      reads.push(name);
      return name.startsWith("$") ? "text" : 42;
    },
    readVariableByKey: (name) => {
      reads.push(name);
      return name.startsWith("$") ? "text" : 42;
    },
    openGame: () => {},
    restartGame: () => {},
    saveGame: () => new ArrayBuffer(8),
    loadSave: () => {},
    selectAction: () => {},
    execSelectedAction: () => {},
    selectObject: () => {},
    execCode: () => {},
    execCounter: () => {},
    updateUserInput: () => {},
  };
  return { raw, handlers, reads };
}

function setup(
  id: "legacy" | "modern" = "modern",
  onTrap?: (error: WebAssembly.RuntimeError) => void,
  createInstance?: () => Promise<QspInstance>,
) {
  const { raw, handlers, reads } = mockEngine(id);
  let cleanups = 0;
  const api = adaptQspEngine(
    raw,
    id,
    () => {
      cleanups++;
    },
    undefined,
    onTrap,
    createInstance,
  );
  return { raw, api, handlers, reads, cleanups: () => cleanups };
}

test("a counter trap stops native calls, releases idle waiters, and reports once", async () => {
  for (const id of ["legacy", "modern"] as const) {
    const trap = new WebAssembly.RuntimeError("memory access out of bounds");
    const faults: Error[] = [];
    const { api, raw, reads, cleanups } = setup(id, (error) => faults.push(error));
    let ticks = 0;
    raw.execCounter = () => {
      ticks++;
      if (id === "modern") return Promise.reject(trap);
      throw trap;
    };
    const pending = api.execCounter();
    const idle = api.whenIdle();
    await assert.rejects(pending, trap);
    await idle;
    await assert.rejects(api.execCounter(), /session has ended/);
    await assert.rejects(api.saveGame(), /session has ended/);
    api.readVariable("nosave");
    api.dispose();
    assert.deepEqual(faults, [trap]);
    assert.equal(api.busy, false);
    assert.equal(ticks, 1);
    assert.deepEqual(reads, []);
    assert.equal(cleanups(), 0);
  }
});

test("a trap while resuming a legacy prompt rejects the suspended action", async () => {
  const trap = new WebAssembly.RuntimeError("trap during input");
  const { api, raw, handlers } = setup("legacy");
  let respond!: (value: string) => void;
  api.on("input", (_, done) => {
    respond = done;
  });
  raw.execCode = () =>
    handlers.get("input")!("Name?", () => {
      throw trap;
    });
  const command = api.execCode("name = input('Name?')");
  respond("Ada");
  await assert.rejects(command, trap);
  await api.whenIdle();
  assert.equal(api.busy, false);
});

test("auto selection uses the legacy engine for Girl Life and honors explicit choices", () => {
  assert.equal(selectEngine("auto", "glife.qsp", new Set()), "legacy");
  assert.equal(
    selectEngine(
      "auto",
      "renamed.qsp",
      new Set(["images/pc/items/blank.jpg", "images/system/icons/clothing/clothes.png"]),
    ),
    "legacy",
  );
  assert.equal(selectEngine("auto", "new-game.qsp", new Set()), "modern");
  assert.equal(selectEngine("modern", "glife.qsp", new Set()), "modern");
});

test("modern numeric variable reads and panel bitmasks retain the player's stable meaning", () => {
  const { api, reads, handlers } = setup();
  assert.equal(api.readVariable("usehtml"), 42);
  assert.equal(api.readVariable("$usercom"), "text");
  api.readVariableByKey("theme", "fcolor");
  assert.deepEqual(reads, ["#usehtml", "$usercom", "#theme"]);
  const panels: unknown[] = [];
  api.on("panel_visibility", (...args) => {
    panels.push(args);
  });
  handlers.get("panel_visibility")!(4 | 8, false);
  assert.deepEqual(panels, [
    [QspPanel.ACTS, false],
    [QspPanel.OBJS, false],
  ]);
});

test("async commands stay busy until completion and propagate rejection", async () => {
  const { api, raw } = setup();
  const command = Promise.withResolvers<void>();
  raw.execCode = () => command.promise;
  const pending = api.execCode("wait 10");
  let idle = false;
  void api.whenIdle().then(() => {
    idle = true;
  });
  await Promise.resolve();
  assert.equal(api.busy, true);
  assert.equal(idle, false);
  command.resolve();
  await pending;
  await api.whenIdle();
  assert.equal(api.busy, false);
  raw.execCode = async () => {
    throw new Error("Failure");
  };
  await assert.rejects(api.execCode("bad"), /Failure/);
  assert.equal(api.busy, false);
});

test("validation errors reject a restore while errors after the saved timer belong to the restored game", async () => {
  const { raw, api, handlers } = setup();
  const data = new ArrayBuffer(8);
  const error = { description: "Location not found!", location: "after_restore", line: 3 };
  raw.loadSave = () => handlers.get("error")?.(error);
  await assert.rejects(api.loadSave(data), /rejected this save file/);
  raw.loadSave = () => {
    handlers.get("timer")?.(0);
    handlers.get("error")?.(error);
  };
  await api.loadSave(data);
  assert.equal(handlers.has("timer"), false);
  assert.equal(handlers.has("error"), false);
  api.dispose();
});

test("only the saved VIEW callback is marked as restored", async () => {
  const { raw, api, handlers } = setup();
  const views: Parameters<QspEvents["view"]>[] = [];
  api.on("view", (...details) => views.push(details));
  raw.loadSave = () => {
    handlers.get("timer")?.(0);
    handlers.get("view")?.("saved.jpg");
    handlers.get("view")?.("from-ongload.jpg");
  };
  await api.loadSave(new ArrayBuffer(8));
  handlers.get("view")?.("clicked.jpg");
  assert.deepEqual(views, [
    ["saved.jpg", "save"],
    ["from-ongload.jpg", "script"],
    ["clicked.jpg", "script"],
  ]);
  api.dispose();
});

test("disposal cancels outstanding operations and suppresses stale engine events", async () => {
  const { api, raw, handlers, cleanups } = setup();
  const command = Promise.withResolvers<void>();
  raw.execCode = () => command.promise;
  let updated = false;
  api.on("main_changed", () => {
    updated = true;
  });
  const staleEvent = handlers.get("main_changed")!;
  const pending = api.execCode("wait 10");
  const rejected = assert.rejects(pending, /session has ended/);
  api.dispose();
  api.dispose();
  await rejected;
  assert.equal(handlers.has("main_changed"), false);
  staleEvent("late");
  command.resolve();
  await api.whenIdle();
  assert.equal(updated, false);
  assert.equal(cleanups(), 1);
  assert.equal(api.busy, false);
});

for (const id of ["legacy", "modern"] as const) {
  test(`${id} script restores isolate instance events and restore the original bindings on failure`, async () => {
    const replacement = mockEngine(id);
    const rejected = mockEngine(id);
    let rejectedCleanups = 0;
    let replacementCleanups = 0;
    const candidates = [
      { raw: rejected.raw, cleanup: () => rejectedCleanups++ },
      { raw: replacement.raw, cleanup: () => replacementCleanups++ },
    ];
    const { api, raw, handlers } = setup(id, undefined, async () => candidates.shift()!);
    const outputs: string[] = [];
    const bytes = new ArrayBuffer(8);
    let restoreError: unknown;
    rejected.raw.loadSave = () => rejected.handlers.get("error")?.({ description: "Bad save" });
    replacement.raw.loadSave = () => {
      replacement.handlers.get("timer")?.(0);
      replacement.handlers.get("main_changed")?.("Restored world");
    };
    api.on("main_changed", (text) => outputs.push(text));
    api.on("load_save", (_path, done) => {
      void api.loadSave(bytes).then(done, (error: unknown) => {
        restoreError = error;
        done();
      });
    });
    raw.execCode = () =>
      new Promise<void>((resolve) => handlers.get("load_save")?.("quick.sav", resolve));

    try {
      await api.openGame(bytes, true);
      const beforeRollback = handlers.get("main_changed")!;
      await api.execCode("opengame 'quick.sav'");
      assert.match(String(restoreError), /rejected this save file/);
      assert.equal(rejectedCleanups, 1);
      beforeRollback("Stale pre-rollback callback");
      handlers.get("main_changed")?.("Original world");

      const beforeRestore = handlers.get("main_changed")!;
      await api.execCode("opengame 'quick.sav'");
      assert.equal(handlers.has("main_changed"), false);
      beforeRestore("Stale retired world callback");
      replacement.handlers.get("main_changed")?.("Still restored");
      assert.deepEqual(outputs, ["Original world", "Restored world", "Still restored"]);
      assert.equal(api.busy, false);
    } finally {
      api.dispose();
    }
    assert.equal(replacementCleanups, 1);
  });
}

test("legacy prompts delay completion, and nested save callbacks can reenter the suspended engine", async () => {
  const { api, raw, handlers } = setup("legacy");
  let resume!: () => void;
  api.on("input", (_message, respond) => {
    resume = () => respond("test");
  });
  raw.execCode = () => {
    handlers.get("input")!("Name?", () => {});
  };
  let completed = false;
  const pending = api.execCode("input 'Name?'").then(() => {
    completed = true;
  });
  await Promise.resolve();
  assert.equal(completed, false);
  assert.equal(api.busy, true);
  resume();
  await pending;
  api.on("save_game", (_path, done) => {
    void api.saveGame().then(() => done());
  });
  raw.execCode = () => {
    handlers.get("save_game")!("quick.sav", () => {});
  };
  await api.execCode("savegame 'quick.sav'");
  assert.equal(api.busy, false);
});
