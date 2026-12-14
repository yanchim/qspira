import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { activateHint, collectLinkHints, hintLabels } from "../src/lib/qsp-link-hints.ts";
import { vite, window } from "./helpers/player-environment.ts";

test("hint labels stay unambiguous when links need multiple letters", () => {
  for (const count of [0, 1, 15, 16, 225, 226, 500]) {
    const labels = hintLabels(count);
    const all = new Set(labels);
    assert.equal(all.size, count);
    assert.equal(labels.length, count);
    for (const label of labels) {
      assert.match(label, /^[A-Z]+$/);
      for (let i = 1; i < label.length; i++) assert.ok(!all.has(label.slice(0, i)));
    }
  }
});

test("hints skip covered or clipped controls and recheck the target before clicking", (t) => {
  const panel = document.createElement("div");
  panel.dataset.qspHints = "";
  panel.innerHTML = `<button><img></button><button disabled></button><button aria-current="page"></button>
    <a href="#covered">Covered</a><button>Outside</button><button role="switch"></button>`;
  document.body.append(panel);
  t.after(() => panel.remove());
  const targets = Array.from(panel.children);
  const rect = (y: number) => new window.DOMRect(0, y, 100, 20);
  t.mock.method(panel, "getBoundingClientRect", () => new window.DOMRect(0, 0, 300, 180));
  for (const [i, target] of targets.entries()) {
    t.mock.method(target, "checkVisibility", () => true);
    t.mock.method(target, "getClientRects", () => [rect(i === 4 ? 175 : i * 30)]);
  }
  let covered = false;
  t.mock.method(document, "elementFromPoint", (_x: number, y: number) => {
    if (y === 10 && !covered) return targets[0].firstElementChild;
    if (y > 170) return targets[4];
    return y === 100 || covered ? panel : targets[(y - 10) / 30];
  });
  const hints = collectLinkHints();
  assert.deepEqual(
    hints.map((hint) => targets.indexOf(hint.target)),
    [0, 5],
  );
  const click = t.mock.fn();
  panel.addEventListener("click", click);
  activateHint(hints[0]);
  assert.equal(click.mock.callCount(), 1);
  covered = true;
  activateHint(hints[0]);
  covered = false;
  targets[5].remove();
  activateHint(hints[1]);
  assert.equal(click.mock.callCount(), 1);
});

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

test("link hints work without Actions and cancel on scene changes or scrolling", async (t) => {
  const { QspShortcuts } = await vite.ssrLoadModule("/src/components/qsp-shortcuts.tsx");
  const panel = document.createElement("div");
  panel.dataset.qspHints = "";
  panel.innerHTML = "<button>Link</button>".repeat(20);
  document.body.append(panel);
  t.after(() => panel.remove());
  t.mock.method(panel, "getBoundingClientRect", () => new window.DOMRect(0, 0, 500, 500));
  const targets = Array.from(panel.children);
  for (const [index, target] of targets.entries()) {
    t.mock.method(target, "checkVisibility", () => true);
    t.mock.method(target, "getClientRects", () => [new window.DOMRect(32, index * 24, 50, 20)]);
  }
  t.mock.method(document, "elementFromPoint", (_x: number, y: number) => targets[(y - 10) / 24]);
  const click = t.mock.fn();
  targets[19].addEventListener("click", click);
  const root = createRoot(document.createElement("div"));
  const screen = { actions: [], objects: [], main: "First", stats: "" };
  const commands = { canChooseAction: true, chooseAction: t.mock.fn() };
  const render = () =>
    root.render(createElement(QspShortcuts, { screen, commands, showChoices: false }));
  const hints = () => document.querySelectorAll("[data-qsp-link-hints] kbd");
  try {
    await act(render);
    const input = document.createElement("input");
    panel.append(input);
    input.focus();
    assert.equal(press("f", "KeyF"), false);
    input.remove();
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    panel.append(menu);
    t.mock.method(menu, "getClientRects", () => [new window.DOMRect(0, 0, 50, 50)]);
    assert.equal(press("f", "KeyF"), false);
    menu.remove();
    for (const options of [
      { ctrlKey: true },
      { metaKey: true },
      { isComposing: true },
      { repeat: true },
    ])
      assert.equal(press("f", "KeyF", options), false);
    await act(() => {
      assert.ok(press("а", "KeyF"));
    });
    assert.equal(hints().length, 20);
    const label = hints()[19].textContent!;
    assert.equal(label.length, 2);
    const type = (letter: string) =>
      act(() => {
        press(letter.toLowerCase(), "Key" + letter);
      });
    await type(label[0]);
    assert.ok(hints().length > 0 && hints().length < 20);
    const remaining = () => Array.from(hints(), (hint) => hint.textContent);
    const before = remaining();
    await act(() => {
      assert.ok(press("o", "KeyO"));
      assert.ok(press("r", "KeyR"));
      assert.ok(press("1", "Digit1"));
      assert.ok(press(label[1].toLowerCase(), "Key" + label[1], { repeat: true }));
    });
    assert.deepEqual(remaining(), before);
    assert.equal(click.mock.callCount(), 0);
    await act(() => {
      press("Backspace", "Backspace");
    });
    assert.equal(hints().length, 20);
    for (const letter of label) await type(letter);
    assert.equal(click.mock.callCount(), 1);
    assert.equal(hints().length, 0);
    for (const options of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      await type("F");
      await act(() => {
        assert.equal(press("l", "KeyL", options), false);
      });
      assert.equal(hints().length, 0);
    }
    await type("F");
    assert.equal(hints().length, 20);
    await act(() => {
      panel.dispatchEvent(new window.Event("scroll"));
    });
    assert.equal(hints().length, 0);
    await type("F");
    assert.equal(hints().length, 20);
    screen.main = "Second";
    await act(render);
    assert.equal(hints().length, 0);
  } finally {
    await act(() => root.unmount());
  }
  assert.equal(press("f", "KeyF"), false);
});
