import assert from "node:assert/strict";
import test from "node:test";

import { QspCommandFeedback } from "../src/lib/qsp-command-feedback.ts";

function setup() {
  const results: unknown[] = [];
  return { results, feedback: new QspCommandFeedback((...result) => results.push(result)) };
}

test("console success waits for all QSP prompts and waits to resume", () => {
  const { feedback, results } = setup();
  let resume!: () => void;
  let second!: () => void;
  feedback.run(() => {
    resume = feedback.suspend(() => {
      second = feedback.suspend(() => {});
    });
  });
  assert.deepEqual(results, []);
  resume();
  assert.deepEqual(results, []);
  second();
  assert.deepEqual(results, [[true]]);
  second();
  assert.equal(results.length, 1);
});

test("QSP errors and thrown commands never also report success", () => {
  const { feedback, results } = setup();
  feedback.run(() => feedback.fail("Syntax error"));
  feedback.run(() => {
    throw new Error("Failure");
  });
  assert.deepEqual(results, [
    [false, "Syntax error"],
    [false, "Error: Failure"],
  ]);
});

test("a disposed console session does not resume old WASM callbacks", () => {
  const { feedback, results } = setup();
  let resume!: () => void;
  let called = false;
  feedback.run(() => {
    resume = feedback.suspend(() => {
      called = true;
    });
  });
  feedback.dispose();
  resume();
  assert.equal(called, false);
  assert.deepEqual(results, []);
});

test("reporting a failed load still releases the file request exactly once", () => {
  const { feedback, results } = setup();
  let resume!: () => void;
  let calls = 0;
  feedback.run(() => {
    resume = feedback.suspend(() => calls++);
  });
  feedback.fail("Save rejected");
  resume();
  resume();
  assert.equal(calls, 1);
  assert.deepEqual(results, [[false, "Save rejected"]]);
});

test("console completion follows asynchronous engine success and failure", async () => {
  const { feedback, results } = setup();
  const { promise: pending, resolve: finish } = Promise.withResolvers<void>();
  feedback.run(() => pending);
  assert.deepEqual(results, []);
  finish();
  await pending;
  await Promise.resolve();
  assert.deepEqual(results, [[true]]);
  feedback.run(async () => {
    throw new Error("Async failure");
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(results.at(-1), [false, "Error: Async failure"]);
});
