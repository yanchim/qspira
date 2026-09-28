import assert from "node:assert/strict";
import test from "node:test";

import { Window } from "happy-dom";

import { qspCompatibility, genericCompatibility } from "../src/lib/qsp-compatibility/index.ts";
import { isQspImageChoice } from "../src/lib/qsp-image-model.ts";

const girlLife = qspCompatibility("glife.qsp", new Set());
function anchor(html: string) {
  const window = new Window();
  return new window.DOMParser()
    .parseFromString(html, "text/html")
    .querySelector("a") as unknown as Element;
}

test("only supported game item previews receive normalized selection sizing", () => {
  const item = anchor(
    '<a href="exec:gt 1"><img src="images/pc/items/gm/dress/1.jpg" height="250"></a>',
  );
  assert.equal(isQspImageChoice(item, girlLife), true);
  assert.equal(isQspImageChoice(item, genericCompatibility), false);
  for (const html of [
    '<a href="exec:gt 1"><img src="images/system/icons/clothing/clothes.png" height="150"></a>',
    '<a href="exec:gt 1"><img src="images/pc/items/gm/dress/1.jpg" height="32"></a>',
    '<a href="exec:gt 1"><img src="images/pc/items/gm/dress/1.jpg" height="250">Details</a>',
    '<a href="https://example.com"><img src="images/pc/items/gm/dress/1.jpg" height="250"></a>',
  ])
    assert.equal(isQspImageChoice(anchor(html), girlLife), false);
});

test("Girl Life conventions do not affect unrelated games", () => {
  assert.equal(genericCompatibility.isEmptyPreview("images/pc/items/blank.jpg"), false);
  assert.equal(genericCompatibility.isConsoleObject("Console"), false);
  assert.equal(girlLife.isEmptyPreview("images/pc/items/blank.jpg"), true);
  assert.equal(girlLife.isConsoleObject("Console"), true);
  assert.equal(qspCompatibility("other.qsp", new Set()), genericCompatibility);
  assert.equal(
    qspCompatibility(
      "renamed.qsp",
      new Set(["images/pc/items/blank.jpg", "images/system/icons/clothing/clothes.png"]),
    ),
    girlLife,
  );
  assert.equal(
    genericCompatibility.statusHeading?.("stat_hide['alert'] = 1", "▲ Alerts"),
    undefined,
  );
  assert.deepEqual(girlLife.statusHeading?.("stat_hide['alert'] = 1", "▲ Alerts"), {
    title: "Alerts",
    expanded: true,
  });
});
