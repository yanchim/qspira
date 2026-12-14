import assert from "node:assert/strict";
import { test } from "node:test";

import { checkForUpdate } from "./release-check.ts";

function release(tag: string, flags = {}) {
  return async () => Response.json({ tag_name: tag, draft: false, prerelease: false, ...flags });
}

test("update checks compare stable release tags numerically", async () => {
  assert.equal(await checkForUpdate("0.4.9", release("v0.4.10")), "v0.4.10");
  assert.equal(await checkForUpdate("0.10.0", release("v0.9.9")), null);
  assert.equal(await checkForUpdate("0.4.1", release("v0.4.1")), null);
  assert.equal(await checkForUpdate("0.4.1", release("v1.0.0")), "v1.0.0");
  assert.equal(await checkForUpdate("0.4.1", release("v1.0.0", { draft: true })), null);
  assert.equal(await checkForUpdate("0.4.1", release("v1.0.0", { prerelease: true })), null);
  for (const tag of ["1.0.0", "v1.0.0-beta.1", "v1.0.0/extra", "v01.0.0", "v1.0"]) {
    assert.equal(await checkForUpdate("0.4.1", release(tag)), null);
  }
});

test("background checks only contact Qspira's public release endpoint and fail quietly", async () => {
  let request: [string, RequestInit] | undefined;
  const result = await checkForUpdate("0.4.1", async (url, options) => {
    request = [url, options];
    throw new Error("offline");
  });
  assert.equal(result, null);
  assert.equal(request?.[0], "https://api.github.com/repos/yanchim/qspira/releases/latest");
  assert.equal(request?.[1].credentials, "omit");
  assert.equal(request?.[1].redirect, "error");
  assert.ok(request?.[1].signal);
  assert.equal(await checkForUpdate("0.4.1", async () => new Response("not json")), null);
  assert.equal(
    await checkForUpdate("0.4.1", async () => new Response(null, { status: 403 })),
    null,
  );
});
