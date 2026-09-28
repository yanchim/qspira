import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { fileResponse } from "./file-response.ts";

test("media responses stream full files and support seeking, suffixes, and HEAD", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "qspira-media-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "video.mp4");
  await writeFile(path, "0123456789");
  const request = (range?: string) =>
    new Request("https://test/video.mp4", {
      headers: range ? { Range: range } : {},
    });
  const full = await fileResponse(path, request());
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("Content-Type"), "video/mp4");
  assert.equal(full.headers.get("Accept-Ranges"), "bytes");
  assert.equal(await full.text(), "0123456789");
  for (const [range, expected, contentRange] of [
    ["bytes=2-5", "2345", "bytes 2-5/10"],
    ["bytes=7-", "789", "bytes 7-9/10"],
    ["bytes=-3", "789", "bytes 7-9/10"],
    ["bytes=2-4,4-6", "23456", "bytes 2-6/10"],
    ["bytes=50-60,2-5", "2345", "bytes 2-5/10"],
  ]) {
    const partial = await fileResponse(path, request(range));
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("Content-Range"), contentRange);
    assert.equal(partial.headers.get("Content-Length"), String(expected.length));
    assert.equal(await partial.text(), expected);
  }
  const unsatisfiable = await fileResponse(path, request("bytes=50-60"));
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers.get("Content-Range"), "bytes */10");
  for (const range of ["items=50-60", "bytes=5-2,2-4", "bytes=0-1,4-5"]) {
    const fallback = await fileResponse(path, request(range));
    assert.equal(fallback.status, 200, range);
    assert.equal(fallback.headers.get("Content-Range"), null);
    assert.equal(await fallback.text(), "0123456789");
  }
  const head = await fileResponse(path, new Request("https://test/video.mp4", { method: "HEAD" }));
  assert.equal(head.headers.get("Content-Length"), "10");
  assert.equal(await head.text(), "");
});
