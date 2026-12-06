import assert from "node:assert/strict";
import test from "node:test";

import {
  center,
  resizeFromEdge,
  resizePreview,
  type PreviewBounds,
} from "../src/lib/qsp-preview-layout.ts";

const frame = { left: 8, top: 8, width: 800, height: 600 };
const start: PreviewBounds = {
  box: { left: 108, top: 108, width: 324, height: 224 },
  imageWidth: 300,
  naturalWidth: 300,
  ratio: 1.5,
  padding: 24,
  minSide: 48,
};

function placed(result: ReturnType<typeof resizePreview>) {
  const width = result.width + start.padding;
  const height = result.width / start.ratio + start.padding;
  return {
    left: frame.left + (frame.width - width) * result.position[0],
    top: frame.top + (frame.height - height) * result.position[1],
    width,
    height,
  };
}

test("a corner resize follows the image diagonal and anchors the opposite corner", () => {
  const result = resizeFromEdge(start, frame, "nw", -60, -40);
  assert.equal(result.width, 360);
  const box = placed(result);
  assert.equal(box.left + box.width, start.box.left + start.box.width);
  assert.equal(box.top + box.height, start.box.top + start.box.height);
});

test("an edge resize stops at the frame and slides the perpendicular axis into view", () => {
  const result = resizeFromEdge(start, frame, "e", 2000, 0);
  const box = placed(result);
  assert.equal(box.left, start.box.left);
  assert.equal(box.left + box.width, frame.left + frame.width);
  assert.equal(box.top, frame.top);
  assert.ok(box.top + box.height <= frame.top + frame.height);
  assert.equal(resizeFromEdge(start, frame, "n", 0, 2000).width, 72);
});

test("resizing a tiny source starts at its displayed size, and a tall image fits the frame", () => {
  const tiny = {
    ...start,
    imageWidth: 12,
    naturalWidth: 12,
    box: { ...start.box, width: 48, height: 48 },
  };
  assert.equal(resizeFromEdge(tiny, frame, "s", 0, 0).width, 12);
  assert.equal(resizePreview({ ...start, naturalWidth: 12 }, frame, center, 1).width, 12);
  const tall = { ...start, imageWidth: 20, ratio: 0.1, box: { ...start.box, width: 48 } };
  const result = resizePreview(tall, frame, center, 4000);
  assert.ok(Math.abs(result.width / tall.ratio + tall.padding - frame.height) < 0.001);
});
