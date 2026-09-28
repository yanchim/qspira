import assert from "node:assert/strict";
import test from "node:test";

import { Window } from "happy-dom";

import { readGirlLifeCart } from "../src/lib/qsp-compatibility/girl-life-cart.ts";

function cart(remove: string, quantity: number | string, add: string) {
  const html = `<table><tr><th>Item</th><th>Owned</th><th>Units/pack</th><th>Cost</th>
    <th colspan="2">Remove 10/1</th><th>In cart</th><th colspan="2">Add 1/10</th></tr>
    <tr><td>Umbrella</td><td>0</td><td>1</td><td>1,000 ₽</td>${remove}<td>${quantity}</td>${add}</tr></table>`;
  const doc = new new Window().DOMParser().parseFromString(html, "text/html");
  return readGirlLifeCart(doc.querySelector("table") as unknown as HTMLTableElement);
}

test("empty and capped cart rows retain the same four steps and only enable game-provided commands", () => {
  const controls = (action: string, steps: number[]) =>
    steps
      .map(
        (n) =>
          `<td><a href="exec:gt 'item_cart', '${action}', 6, ${n}"><img src="icon.png"></a></td>`,
      )
      .join("");
  const empty = cart("<td></td><td></td>", 0, controls("add", [1, 10]))!.rows[0];
  const full = cart(controls("remove", [10, 1]), 1, '<td colspan="2">Max</td>')!.rows[0];
  for (const row of [empty, full]) {
    assert.deepEqual(
      [...row.remove, ...row.add].map((action) => action.amount),
      ["10", "1", "1", "10"],
    );
  }
  assert.equal(empty.add[0].code, "gt 'item_cart', 'add', 6, 1");
  assert.equal(full.remove[1].code, "gt 'item_cart', 'remove', 6, 1");
  assert.ok(empty.remove.every((action) => !action.code));
  assert.ok(full.add.every((action) => !action.code));
  assert.equal(full.limit, "Max");
  assert.equal(cart("<td></td><td></td>", 0, controls("unknown", [1, 10])), undefined);
});

test("a linked cart quantity is left to the original table renderer", () => {
  assert.equal(
    cart("<td></td><td></td>", "<a href=\"exec:gs 'details'\">1</a>", '<td colspan="2">Max</td>'),
    undefined,
  );
});
