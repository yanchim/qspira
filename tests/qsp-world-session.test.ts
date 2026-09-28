import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { adaptQspEngine, type RawQspEngine } from "../src/lib/qsp-engine/adapter.ts";
import type { EngineId, QspErrorData } from "../src/lib/qsp-engine/contracts.ts";
import { sameSaveEngine } from "../src/lib/qsp-save-key.ts";
import { QspWorldSession } from "../src/lib/qsp-world-session.ts";

for (const engine of ["legacy", "modern"] as const satisfies readonly EngineId[]) {
  test(`${engine} world changes switch save libraries only after the new file is accepted`, async () => {
    const listeners = new Set<(error: QspErrorData) => void>();
    const raw = {
      on: (_event: string, fn: (e: QspErrorData) => void) => listeners.add(fn),
      off: (_event: string, fn: (e: QspErrorData) => void) => listeners.delete(fn),
      openGame(data: ArrayBuffer) {
        if (!data.byteLength)
          for (const fn of listeners) fn({ description: "Invalid game" } as QspErrorData);
      },
    } as unknown as RawQspEngine;
    const api = adaptQspEngine(raw, engine, () => {});
    const opened: string[] = [];
    const world = new QspWorldSession(api, {
      status() {},
      showManager() {},
      opened(name) {
        opened.push(name);
      },
    });
    const a = new Uint8Array([1]).buffer;
    const b = new Uint8Array([2]).buffer;
    const expected = (data: ArrayBuffer) =>
      createHash("sha256").update(new Uint8Array(data)).digest("hex") +
      (engine === "legacy" ? "" : ":modern");
    await world.open("Apple.qsp", a);
    const first = world.saves!;
    assert.equal(first.game, expected(a));
    await assert.rejects(world.open("Invalid.qsp", new ArrayBuffer(0)), /Invalid game/);
    assert.equal(world.saves, first);
    assert.equal(world.name, "Apple.qsp");
    const opening = world.open("Berry.qsp", b, "chapters/Berry.qsp");
    world.resources.replace([["poster.png", "/replacement/poster.png"]]);
    await opening;
    assert.equal(world.resources.get("poster.png"), "/replacement/poster.png");
    assert.equal(world.name, "Berry.qsp");
    assert.equal(world.saves?.game, expected(b));
    assert.ok(sameSaveEngine(first.game, expected(b)));
    assert.ok(
      !sameSaveEngine(first.game, engine === "legacy" ? expected(b) + ":modern" : "bare-hash"),
    );
    await assert.rejects(first.save("same.sav", true), /session has ended/);
    const late = world.open("Apple.qsp", a);
    world.dispose();
    await late;
    assert.deepEqual(opened, ["Apple.qsp", "Berry.qsp"]);
    api.dispose();
  });
}
