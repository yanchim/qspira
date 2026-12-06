import assert from "node:assert/strict";
import test from "node:test";

import { girlLife } from "../src/lib/qsp-compatibility/girl-life.ts";
import { colorKey, paletteColor, readQspPalette } from "../src/lib/qsp-palette.ts";

type Reader = Parameters<typeof readQspPalette>[0];
function reader(table: string, alternate: string, background = 0xffffff): Reader {
  return {
    readVariable: (name: string) =>
      ({ bcolor: background, fcolor: 0, lcolor: 0xcd5a6a })[name] ?? 0,
    readVariableByKey: (_name: string, key: string) =>
      ({ table_bg: table, table_bg_alt: alternate })[key] ?? "",
  } as Reader;
}

test("food-menu background attributes and parsed inline colors share theme roles", () => {
  const palette = girlLife.readPalette(reader("#ffffff", "#E6F2FF"));
  assert.equal(paletteColor("white", palette.backgrounds), "var(--background)");
  assert.equal(paletteColor("rgb(230, 242, 255)", palette.backgrounds), "var(--muted)");
  assert.equal(paletteColor("#000", palette.foregrounds), "var(--foreground)");
  assert.equal(paletteColor("#6a5acd", palette.foregrounds), "var(--foreground)");
});

test("table roles follow game palette changes rather than a fixed set of colors", () => {
  const palette = girlLife.readPalette(reader("#bcc0cc", "#acb0be", 0xeeeeee));
  assert.equal(paletteColor("rgb(188, 192, 204)", palette.backgrounds), "var(--background)");
  assert.equal(paletteColor("#acb0be", palette.backgrounds), "var(--muted)");
  assert.equal(paletteColor("#eee", palette.backgrounds), "var(--background)");
});

test("unrelated semantic colors and translucent overlays retain their game-authored values", () => {
  const palette = readQspPalette(reader("#abcdef", "#123456"));
  for (const value of [
    "red",
    "#abcdef",
    "#123456",
    "#e64553",
    "rgb(255, 230, 230)",
    "rgba(255, 255, 255, 0.5)",
    "transparent",
  ])
    assert.equal(paletteColor(value, palette.backgrounds), value);
  assert.equal(paletteColor("red", palette.foregrounds), "red");
  assert.equal(colorKey("#ABC"), "#aabbcc");
  assert.equal(colorKey("rgb(256, 0, 0)"), undefined);
});
