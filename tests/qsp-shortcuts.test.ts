import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { vite, window } from "./helpers/player-environment.ts";

test("choice shortcuts distinguish keypad digits from keypad navigation", async () => {
  const { useQspShortcuts } = await vite.ssrLoadModule("/src/hooks/use-qsp-shortcuts.ts");
  const choices: number[] = [];
  function Player() {
    useQspShortcuts(["first", "second"], true, (index: number) => choices.push(index));
    return null;
  }
  const root = createRoot(document.createElement("div"));
  function press(key: string, code: string) {
    const event = new window.KeyboardEvent("keydown", { key, code, cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  try {
    await act(() => root.render(createElement(Player)));
    assert.equal(press("ArrowDown", "Numpad2"), false);
    assert.equal(press("End", "Numpad1"), false);
    assert.deepEqual(choices, []);
    assert.equal(press("2", "Numpad2"), true);
    assert.equal(press("&", "Digit1"), true);
    assert.deepEqual(choices, [1, 0]);
  } finally {
    await act(() => root.unmount());
  }
});
