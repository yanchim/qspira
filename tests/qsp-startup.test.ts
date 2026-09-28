import assert from "node:assert/strict";
import test from "node:test";

import type { QspEngine, QspErrorData } from "../src/lib/qsp-engine/contracts.ts";
import { openQspWorld, restartQspGame } from "../src/lib/qsp-startup.ts";

const failure: QspErrorData = {
  errorCode: 1,
  description: "Invalid game",
  location: "start",
  actionIndex: -1,
  line: 1,
  localLine: 1,
  lineSrc: "",
};

function engine(stage: "open" | "restart" | "throw" | "valid") {
  const listeners = new Set<(error: QspErrorData) => void>();
  let restarts = 0;
  const api = {
    on: (_event: string, listener: (error: QspErrorData) => void) => {
      listeners.add(listener);
    },
    off: (_event: string, listener: (error: QspErrorData) => void) => {
      listeners.delete(listener);
    },
    openGame: () => {
      if (stage === "throw") throw new Error("Engine failure");
      if (stage === "open") for (const listener of listeners) listener(failure);
    },
    restartGame: () => {
      restarts += 1;
      if (stage === "restart") for (const listener of listeners) listener(failure);
    },
  } as Pick<QspEngine, "on" | "off" | "openGame" | "restartGame">;
  return { api, listeners, restarts: () => restarts };
}

test("invalid game data never starts a game and releases the temporary error listener", async () => {
  const subject = engine("open");
  await assert.rejects(() => openQspWorld(subject.api, new ArrayBuffer(0)), {
    message: "QSP error: Invalid game (start:1)",
    cause: failure,
  });
  assert.equal(subject.restarts(), 0);
  assert.equal(subject.listeners.size, 0);
});

test("startup script errors are returned without replacing them with success", async () => {
  const subject = engine("restart");
  assert.equal(await restartQspGame(subject.api), failure);
  assert.equal(subject.restarts(), 1);
  assert.equal(subject.listeners.size, 0);
});

test("successful and thrown startup paths both release temporary listeners", async () => {
  const valid = engine("valid");
  await openQspWorld(valid.api, new ArrayBuffer(0));
  assert.equal(await restartQspGame(valid.api), undefined);
  assert.equal(valid.restarts(), 1);
  assert.equal(valid.listeners.size, 0);
  const broken = engine("throw");
  await assert.rejects(() => openQspWorld(broken.api, new ArrayBuffer(0)), /Engine failure/);
  assert.equal(broken.listeners.size, 0);
});
