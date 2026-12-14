import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { vite, window } from "./helpers/player-environment.ts";

function press(key: string, code: string, options = {}) {
  const event = new window.KeyboardEvent("keydown", { key, code, cancelable: true, ...options });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

test("toolbar shortcuts follow the available controls and respect editing and modifiers", async (t) => {
  const { useQspShortcuts } = await vite.ssrLoadModule("/src/hooks/use-qsp-shortcuts.ts");
  const container = document.createElement("div");
  document.body.append(container);
  t.after(() => container.remove());
  const clicks: string[] = [];
  function Toolbar({ desktop }: { desktop: boolean }) {
    useQspShortcuts(undefined, false, () => {});
    return createElement(
      "header",
      { "data-qsp-toolbar": "" },
      createElement("input", {
        type: "file",
        "aria-keyshortcuts": "O",
        onClick: () => clicks.push("open"),
      }),
      createElement("button", {
        disabled: true,
        "aria-keyshortcuts": "S",
        onClick: () => clicks.push("save"),
      }),
      createElement("button", {
        "aria-keyshortcuts": desktop ? "R Control+L Meta+L" : "R",
        onClick: () => clicks.push("load"),
      }),
      createElement("textarea"),
    );
  }
  const root = createRoot(container);
  try {
    await act(() => root.render(createElement(Toolbar, { desktop: false })));
    assert.equal(press("o", "KeyO"), true);
    press("o", "KeyO", { repeat: true });
    assert.equal(press("s", "KeyS"), false);
    assert.equal(press("l", "KeyL", { ctrlKey: true }), false);
    assert.equal(press("r", "KeyR", { metaKey: true }), false);
    assert.equal(press("r", "KeyR", { isComposing: true }), false);
    assert.equal(press("R", "KeyR", { shiftKey: true }), false);
    assert.equal(press("к", "KeyR"), true);
    assert.deepEqual(clicks, ["open", "load"]);
    await act(() => root.render(createElement(Toolbar, { desktop: true })));
    assert.equal(press("l", "KeyL", { metaKey: true }), true);
    assert.equal(press("l", "KeyL", { ctrlKey: true }), true);
    container.querySelector("textarea")!.focus();
    assert.equal(press("o", "KeyO"), false);
    assert.equal(press("l", "KeyL", { ctrlKey: true }), false);
    assert.deepEqual(clicks, ["open", "load", "load", "load"]);
  } finally {
    await act(() => root.unmount());
  }
});

test("choice shortcuts support multi-digit actions and distinguish keypad navigation", async () => {
  const { useQspShortcuts } = await vite.ssrLoadModule("/src/hooks/use-qsp-shortcuts.ts");
  const choices: number[] = [];
  function Player() {
    useQspShortcuts(Array.from({ length: 12 }), true, (index: number) => choices.push(index));
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(() => root.render(createElement(Player)));
    assert.equal(press("ArrowDown", "Numpad2"), false);
    assert.equal(press("End", "Numpad1"), false);
    assert.deepEqual(choices, []);
    assert.equal(press("2", "Numpad2"), true);
    assert.equal(press("&", "Digit1"), true);
    assert.equal(press("2", "Digit2"), true);
    assert.equal(press("0", "Digit0"), true);
    assert.deepEqual(choices, [1, 11, 9]);
  } finally {
    await act(() => root.unmount());
  }
});

test("direction keys follow the docked layout, skip hidden panels and allow held scrolling", async (t) => {
  const { useQspShortcuts } = await vite.ssrLoadModule("/src/hooks/use-qsp-shortcuts.ts");
  t.mock.method(window, "matchMedia", () => ({ matches: true }));
  function pane(name: string, x: number) {
    const panel = document.createElement("section");
    panel.dataset.workspacePanel = name;
    const viewport = document.createElement("div");
    viewport.dataset.slot = "scroll-area-viewport";
    viewport.tabIndex = -1;
    panel.append(viewport);
    document.body.append(panel);
    t.after(() => panel.remove());
    const rect = new window.DOMRect(x, 0, 120, 180);
    t.mock.method(viewport, "checkVisibility", () => !panel.hidden);
    t.mock.method(viewport, "getBoundingClientRect", () => rect);
    t.mock.method(viewport, "scrollIntoView", () => {});
    const scroll = t.mock.method(viewport, "scrollBy", () => {});
    return { viewport, panel, rect, scroll };
  }
  const stats = pane("info", 360);
  const objects = pane("objects", 180);
  const main = pane("story", 0);
  function Player() {
    useQspShortcuts([], true, () => {});
    return null;
  }
  const root = createRoot(document.createElement("div"));
  try {
    await act(() => root.render(createElement(Player)));
    const shift = { shiftKey: true };
    assert.equal(press("L", "KeyL", shift), true);
    assert.equal(document.activeElement, objects.viewport);
    press("j", "KeyJ");
    press("j", "KeyJ", { repeat: true });
    assert.equal(objects.scroll.mock.callCount(), 2);
    assert.deepEqual(objects.scroll.mock.calls[0].arguments[0], {
      left: 0,
      top: 64,
      behavior: "instant",
    });
    assert.equal(main.scroll.mock.callCount(), 0);
    press("H", "KeyH", shift);
    assert.equal(document.activeElement, main.viewport);
    objects.panel.hidden = true;
    press("L", "KeyL", shift);
    assert.equal(document.activeElement, stats.viewport);
    main.rect.x = 540;
    press("L", "KeyL", shift);
    assert.equal(document.activeElement, main.viewport);
    assert.equal(press("k", "KeyK", { ctrlKey: true }), false);
    assert.equal(press("j", "KeyJ", { isComposing: true }), false);
    assert.equal(main.scroll.mock.callCount(), 0);
  } finally {
    await act(() => root.unmount());
  }
});

test("vertical commands follow the scrolling workspace until the panel can scroll itself", async (t) => {
  const { useQspShortcuts } = await vite.ssrLoadModule("/src/hooks/use-qsp-shortcuts.ts");
  t.mock.method(window, "matchMedia", () => ({ matches: true }));
  const workspace = document.createElement("div");
  workspace.dataset.slot = "scroll-area-viewport";
  workspace.innerHTML =
    '<section data-workspace-panel="story"><div data-slot="scroll-area-viewport"></div></section>';
  document.body.append(workspace);
  t.after(() => workspace.remove());
  const panel = workspace.querySelector("div")!;
  Object.defineProperties(workspace, {
    clientHeight: { value: 400 },
    scrollHeight: { value: 1200 },
  });
  Object.defineProperties(panel, {
    clientHeight: { value: 900, configurable: true },
    scrollHeight: { value: 900 },
  });
  t.mock.method(panel, "checkVisibility", () => true);
  t.mock.method(panel, "getBoundingClientRect", () => new window.DOMRect(0, 0, 800, 900));
  const outer = t.mock.method(workspace, "scrollBy", () => {});
  const inner = t.mock.method(panel, "scrollBy", () => {});
  function Player() {
    useQspShortcuts([], true, () => {});
    return null;
  }
  const root = createRoot(document.createElement("div"));
  t.after(async () => act(() => root.unmount()));
  await act(() => root.render(createElement(Player)));
  press("j", "KeyJ");
  press("d", "KeyD");
  press("G", "KeyG", { shiftKey: true });
  workspace.scrollTop = 800;
  press("k", "KeyK");
  press("u", "KeyU");
  press("g", "KeyG");
  press("g", "KeyG");
  assert.deepEqual(
    outer.mock.calls.map((call) => call.arguments[0].top),
    [64, 200, 800, -64, -200, -800],
  );
  assert.equal(inner.mock.callCount(), 0);
  Object.defineProperty(panel, "clientHeight", { value: 300 });
  press("d", "KeyD");
  assert.equal(inner.mock.calls[0].arguments[0].top, 150);
});

test("panel scrolling eases each step and never queues a long tail on key repeat", async (t) => {
  const { createPanelScroller } = await vite.ssrLoadModule("/src/lib/qsp-panel-scroller.ts");
  const area = document.createElement("div");
  document.body.append(area);
  t.after(() => area.remove());
  let top = 0;
  t.mock.method(area, "scrollBy", (delta: ScrollToOptions) => {
    top += delta.top ?? 0;
  });
  t.mock.method(window, "matchMedia", () => ({ matches: false }));
  let frame: FrameRequestCallback | undefined;
  t.mock.method(window, "requestAnimationFrame", (callback: FrameRequestCallback) => {
    assert.equal(frame, undefined);
    frame = callback;
    return 1;
  });
  t.mock.method(window, "cancelAnimationFrame", () => {
    frame = undefined;
  });
  let now = window.performance.now();
  function tick() {
    const callback = frame;
    frame = undefined;
    now += 16;
    callback?.(now);
  }
  const scroller = createPanelScroller();
  scroller.scroll(area, "J", false);
  tick();
  assert.ok(top > 0 && top < 64);
  for (let i = 0; i < 10; i++) {
    scroller.scroll(area, "J", true);
    const before = top;
    tick();
    assert.ok(top > before && top - before < 64);
  }
  const released = top;
  for (let i = 0; i < 20; i++) tick();
  assert.ok(top > released && top - released <= 64);
  assert.equal(frame, undefined);
  scroller.scroll(area, "K", false);
  scroller.stop();
  assert.equal(frame, undefined);
});
