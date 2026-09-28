import assert from "node:assert/strict";
import test from "node:test";

import { Window } from "happy-dom";

import { readQspNavigation } from "../src/lib/qsp-navigation.ts";

function read(html: string) {
  const window = new Window();
  const document = new window.DOMParser().parseFromString(html, "text/html");
  return readQspNavigation(document.querySelector("table") as unknown as HTMLTableElement);
}

test("ragged navigation rows retain every action in source order", () => {
  const items = read(
    '<table><tr><th>Index</th><th><a href="exec:gt 1">State</a></th></tr><tr><th><a href="exec:gt 2">Traits</a></th></tr></table>',
  );
  assert.deepEqual(
    items?.map(({ label, code }) => [label, code]),
    [
      ["Index", undefined],
      ["State", "gt 1"],
      ["Traits", "gt 2"],
    ],
  );
});

test("unused settings slots disappear but disabled history remains with its hint", () => {
  const items = read(
    '<table><tr><th>Main</th><th><a href="exec:"></a></th><th><a href="exec:gt 1">Catalog</a></th><th title="Enable in Settings"><font color="#888888">History</font></th></tr></table>',
  );
  assert.equal(items?.length, 3);
  assert.equal(items?.[0].disabled, false);
  assert.equal(items?.[2].disabled, true);
  assert.equal(items?.[2].title, "Enable in Settings");
});

test("two-link storage navigation does not invent a selected page", () => {
  const items = read(
    '<table><tr><th><a href="exec:gt 1">Storage</a></th><th><a href="exec:gt 2">Unwanted</a></th></tr></table>',
  );
  assert.equal(items?.length, 2);
  assert(items?.every((item) => item.code !== undefined));
});

test("data tables, image menus, and unnamed real commands retain their original rendering", () => {
  for (const html of [
    '<table><tr><th>Name</th><th><a href="exec:sort">Sort</a></th></tr><tr><td>Item</td><td>5</td></tr></table>',
    '<table><tr><th>Main</th><th><a href="exec:go"><img src="banner.png"></a></th></tr></table>',
    '<table><tr><th>Main</th><th><a href="exec:go"></a></th></tr></table>',
  ])
    assert.equal(read(html), null);
});
