import assert from "node:assert/strict";
import test from "node:test";

import { QspScheduler } from "../src/lib/qsp-scheduler.ts";

test("a disposed engine receives neither WAIT completions nor timer ticks", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let calls = 0;
  const scheduler = new QspScheduler(() => calls++);
  scheduler.setTimer(50);
  scheduler.wait(100, () => calls++);
  context.mock.timers.tick(50);
  assert.equal(calls, 1);
  scheduler.dispose();
  scheduler.wait(10, () => calls++);
  scheduler.setTimer(10);
  context.mock.timers.tick(1000);
  assert.equal(calls, 1);
});

test("changing a game timer replaces the interval and completes waits once", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let ticks = 0,
    waits = 0;
  const scheduler = new QspScheduler(() => ticks++);
  scheduler.setTimer(100);
  scheduler.setTimer(50);
  scheduler.wait(25, () => waits++);
  context.mock.timers.tick(50);
  assert.equal(ticks, 1);
  assert.equal(waits, 1);
  scheduler.setTimer(0);
  context.mock.timers.tick(1000);
  assert.equal(ticks, 1);
  assert.equal(waits, 1);
  scheduler.dispose();
});
