import assert from "node:assert/strict";
import test from "node:test";

import { resourcePath } from "../src/lib/qsp-resource-path.ts";

test("matches Girl Life resource paths containing repeated separators", () => {
  assert.equal(
    resourcePath("images/locations/pavlovsk/community/swim//toploosen.jpg"),
    "images/locations/pavlovsk/community/swim/toploosen.jpg",
  );
});

test("uses the same relative path for Windows separators, dot segments, and casing", () => {
  for (const path of [
    "././Images/Room/../Photo.JPG",
    String.raw`Images\Room\..\Photo.JPG`,
    "/Images//./Photo.JPG",
  ])
    assert.equal(resourcePath(path), "images/photo.jpg");
  assert.equal(resourcePath("Images/My Photo%20#1.JPG"), "images/my photo%20#1.jpg");
});

test("never resolves a path outside the selected resource root", () => {
  for (const path of ["../photo.jpg", "images/../../photo.jpg", "", "./"])
    assert.equal(resourcePath(path), "");
});
