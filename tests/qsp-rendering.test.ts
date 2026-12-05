import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

import { QspCommandFeedback } from "../src/lib/qsp-command-feedback.ts";
import { girlLife } from "../src/lib/qsp-compatibility/girl-life.ts";
import { genericCompatibility } from "../src/lib/qsp-compatibility/index.ts";
import type { QspPrompt } from "../src/lib/qsp-dialog.ts";
import { QspResources } from "../src/lib/qsp-resources.ts";
import { QspSaveSession } from "../src/lib/qsp-save-session.ts";

const window = new Window();
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, value: true });
for (const key of [
  "window",
  "localStorage",
  "document",
  "DOMParser",
  "Node",
  "Element",
  "HTMLElement",
  "HTMLAnchorElement",
  "HTMLTableElement",
  "HTMLTableRowElement",
  "HTMLTableCellElement",
] as const)
  Object.defineProperty(globalThis, key, { configurable: true, value: window[key] });

// Use the same TSX modules and aliases as the player, without starting a web server.
const vite = await createServer({
  configFile: false,
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
after(async () => {
  await vite.close();
  await window.happyDOM.close();
});
const { QspWorkspace } = await vite.ssrLoadModule("/src/components/qsp-workspace.tsx");
const { SoundSettingsProvider } = await vite.ssrLoadModule(
  "/src/components/sound-settings-provider.tsx",
);
function workspace(overrides: Record<string, unknown>) {
  const player = {
    main: "Story",
    stats: "",
    actions: [],
    objects: [],
    visible: {},
    resourcePaths: new Set(),
    htmlEnabled: true,
    gameReady: true,
    compatibility: girlLife,
    resolveResource: () => undefined,
    ...overrides,
  };
  return new window.DOMParser().parseFromString(
    renderToStaticMarkup(
      createElement(SoundSettingsProvider, null, createElement(QspWorkspace, { player })),
    ),
    "text/html",
  );
}

test("a closed status heading keeps subsequent mod actions in source order, including duplicates", () => {
  const link = "<a href=\"exec:gt 'mod_options'\">Mod options</a>";
  const doc = workspace({
    stats: "<a href=\"exec:stat_hide['relations'] = 0\">▽Relationships</a>" + link.repeat(4),
  });
  const buttons = doc.querySelectorAll('[aria-label="Info content"] button');
  assert.equal(buttons[0].getAttribute("aria-expanded"), "false");
  assert.deepEqual(
    Array.from(buttons, (b) => b.textContent),
    ["Relationships", ...Array(4).fill("Mod options")],
  );
});

test("image links remain named controls when their whole icon table has missing resources", () => {
  const stats =
    '<table><tr><td><a href="exec:savegame"><img src="save.png" title="Quick save"></a></td><td><a href="exec:opengame"><img src="load.png" alt="Quick load"></a></td></tr></table>';
  const doc = workspace({ stats });
  const buttons = doc.querySelectorAll('[aria-label="Info content"] button');
  assert.deepEqual(
    Array.from(buttons, (b) => b.textContent),
    ["Quick save", "Quick load"],
  );
});

test("unchanged game markup renders images from a newly selected folder", async () => {
  const { QspMarkup } = await vite.ssrLoadModule("/src/components/qsp-markup/qsp-markup.tsx");
  const html = '<img src="portrait.png" alt="Portrait">';
  const resources = new QspResources();
  const container = document.createElement("div");
  const root = createRoot(container);
  const props = { html, enabled: true, execute: () => {}, resolveResource: resources.resolve };
  try {
    resources.replace([["portrait.png", "/old/portrait.png"]]);
    resources.prepareMarkup(html);
    await act(() =>
      root.render(createElement(QspMarkup, { ...props, resourcePaths: resources.paths })),
    );
    assert.match(decodeURIComponent(container.querySelector("img")!.src), /\/old\/portrait\.png$/);

    resources.replace([["portrait.png", "/new/portrait.png"]]);
    await act(() =>
      root.render(createElement(QspMarkup, { ...props, resourcePaths: resources.paths })),
    );
    assert.match(decodeURIComponent(container.querySelector("img")!.src), /\/new\/portrait\.png$/);
  } finally {
    await act(() => root.unmount());
  }
});

test("colored navigation cells and status icons keep their backgrounds and actions", () => {
  const main =
    '<table bgcolor="#123456"><tr><th>Main</th><th><a href="exec:next">Next</a></th></tr></table>';
  const stats =
    '<table><tr><td><a href="exec:shift"><span style="background:#13825c"><img src="job.png" title="Shift starts soon"></span></a></td></tr></table>';
  const doc = workspace({ main, stats, resolveResource: () => "/job.png" });
  const nav = doc.querySelector('[aria-label="Story"] table')!;
  assert.ok(nav.getAttribute("style")?.includes("#123456"));
  assert.equal(nav.querySelector("button")?.textContent, "Next");
  const icon = doc.querySelector('[aria-label="Info content"] button span img')!;
  assert.ok(icon.parentElement?.getAttribute("style")?.includes("#13825c"));
  assert.equal(icon.getAttribute("alt"), "Shift starts soon");
});

test("objects and choices keep engine and inline images or their fallback text", () => {
  const items = {
    objects: [{ name: "", image: "key.png" }],
    actions: [{ name: '<img src="map.png" alt="Map">', image: "" }],
  };
  const doc = workspace({ ...items, resolveResource: (path: string) => "/" + path });
  assert.equal(
    doc.querySelector('[aria-label="Object list"] button img')?.getAttribute("src"),
    "/key.png",
  );
  assert.equal(
    doc.querySelector('[aria-label="Choice list"] button img')?.getAttribute("alt"),
    "Map",
  );
  const missing = workspace(items);
  assert.equal(missing.querySelector('[aria-label="Object list"] button')?.textContent, "key");
  assert.equal(missing.querySelector('[aria-label="Choice list"] button')?.textContent, "1Map");
  const plain = workspace({ actions: [{ name: "<Map>", image: "" }], htmlEnabled: false });
  assert.equal(plain.querySelector('[aria-label="Choice list"] button')?.textContent, "1<Map>");
});

test("list callbacks can prepare both engine icons and images in modern object titles before a resource folder is selected", () => {
  const resources = new QspResources();
  const item = { name: "internal", image: "icon.png", title: '<img src="key.png" alt="Door key">' };
  resources.prepareList([item]);
  resources.replace([
    ["icon.png", "/game/icon.png"],
    ["key.png", "/game/key.png"],
  ]);
  const doc = workspace({ objects: [item], resolveResource: resources.resolve });
  const icons = doc.querySelectorAll('[aria-label="Object list"] button img');
  assert.deepEqual(
    Array.from(icons, (image) => image.getAttribute("src")),
    [resources.resolve("icon.png"), resources.resolve("key.png")],
  );
  assert.equal(icons[1].getAttribute("alt"), "Door key");
});

test("hidden game panels leave input independently available", () => {
  const doc = workspace({ visible: { 0: false, 1: false, 2: false, 3: true } });
  assert.equal(
    doc.querySelector('[aria-label="Info sidebar"], [aria-label="Available actions"]'),
    null,
  );
  assert.ok(doc.querySelector('[aria-label="Game input"]'));
  const storyOnly = workspace({ visible: { 0: false, 1: false, 2: false, 3: false } });
  assert.equal(storyOnly.querySelector('[aria-label="Game controls"]'), null);
  assert.ok(storyOnly.querySelector('[aria-label="Story"]'));
});

function overviewTable(rows: string) {
  return `<table><colgroup>${"<col>".repeat(12)}</colgroup>
    <tr><td colspan="12"><big><b>Advanced Options</b></big><br><small>Change settings</small></td></tr>
    ${rows}</table>`;
}

function overviewSetting(label: string, value: string, statement: string, columns = 4) {
  return `<td colspan="${columns}"><a href="exec:${statement} &amp; gt 'intro_overview'"><table>
    <tr><td><b>${label}</b></td></tr><tr><td>${value}</td></tr></table></a></td>`;
}

test("Girl Life overview keeps authored switch state and fields following a closed section", () => {
  const main = overviewTable(
    "<tr>" +
      overviewSetting("Body", "Hidden", "overview_show_body = 1 - overview_show_body", 12) +
      "</tr><tr>" +
      overviewSetting("Comb", "Yes", "comb = 1 - comb") +
      overviewSetting("Umbrella", "No", "umbrella = 1 - umbrella") +
      "</tr>",
  );
  const story = workspace({ main }).querySelector('[aria-label="Story"]')!;
  assert.equal(story.querySelector('[aria-expanded="false"]')?.textContent, "Body");
  const switches = Array.from(story.querySelectorAll('[role="switch"]'), (el) => [
    el.getAttribute("aria-label"),
    el.getAttribute("aria-checked"),
  ]);
  assert.deepEqual(switches, [
    ["Comb: Yes", "true"],
    ["Umbrella: No", "false"],
  ]);
});

test("mixed overview tables preserve extra text, image actions, external links and captions", () => {
  const icon = '<a href="exec:map"><img src="map.png" alt="Map"></a>';
  const help = '<a href="https://example.org/help">Help</a>';
  const setting = overviewSetting("Comb", "Yes", "comb = 1 - comb");
  for (const extra of [
    setting + '</tr><tr><td colspan="4">' + icon + '</td><td colspan="4">' + help + "</td>",
    setting.replace("Yes</td>", "Yes " + icon + " and " + help + "</td>"),
    setting.replace("</a></td>", "</a> More " + icon + help + "</td>"),
  ]) {
    const main = overviewTable("<tr>" + extra + "</tr>");
    const story = workspace({ main }).querySelector('[aria-label="Story"]')!;
    assert.ok(story.querySelector("table"));
    assert.equal(story.querySelector('[role="switch"]'), null);
    assert.equal(story.querySelector('a[href="https://example.org/help"]')?.textContent, "Help");
    assert.ok(Array.from(story.querySelectorAll("button")).some((b) => b.textContent === "Map"));
    assert.match(story.textContent, /Change settings/);
  }
  const captioned = overviewTable("<tr>" + setting + "</tr>").replace(
    "<colgroup>",
    "<caption>Equipment</caption><colgroup>",
  );
  assert.equal(workspace({ main: captioned }).querySelector("caption")?.textContent, "Equipment");
});

test("a name set to Yes keeps its edit action; other games keep a native settings table", () => {
  const main = overviewTable(
    "<tr>" + overviewSetting("Nickname", "Yes", "$name = input('Nickname')") + "</tr>",
  );
  const story = workspace({ main }).querySelector('[aria-label="Story"]')!;
  assert.ok(story.querySelector('button[aria-label="Change Nickname, current value Yes"]'));
  const other = workspace({ main, compatibility: genericCompatibility }).querySelector(
    '[aria-label="Story"]',
  )!;
  assert.ok(other.querySelector("table"));
  assert.equal(other.querySelector('[aria-label="Change Nickname, current value Yes"]'), null);
});

test("a data table retains its header scope, footer, and linked total", () => {
  const main =
    '<table><thead><tr><th scope="col">Item</th><th scope="col">Cost</th></tr></thead><tbody><tr><td>Soap</td><td>5</td></tr></tbody><tfoot><tr><th scope="row">Total</th><td><a href="exec:total">Details</a></td></tr></tfoot></table>';
  const story = workspace({ main }).querySelector('[aria-label="Story"]')!;
  assert.equal(story.querySelector("thead th")?.getAttribute("scope"), "col");
  assert.equal(story.querySelector('tfoot th[scope="row"]')?.textContent, "Total");
  assert.equal(story.querySelector("tfoot button")?.textContent, "Details");
});

test("an inventory card keeps image-only slot and preview actions even when the placeholder is missing", () => {
  const main =
    '<table><tr><th>Slot</th><th>Preview</th><th>Other</th><th></th></tr><tr><td><a href="exec:slot"><img src="slot.png" alt="Open slot"></a></td><td><a href="exec:preview"><img src="images/pc/items/blank.jpg" alt="Preview slot"></a></td><td></td><td><a href="exec:select">Select</a></td></tr></table>';
  const story = workspace({ main }).querySelector('[aria-label="Story"]')!;
  assert.deepEqual(
    Array.from(story.querySelectorAll("button"), (b) => b.textContent),
    ["Open slot", "Preview slot", "Select"],
  );
});

test("Info tables retain empty columns, spanning spacer rows, and column definitions", () => {
  const stats =
    '<table><colgroup><col><col><col></colgroup><tr><th>Item</th><th>Held</th><th>Cost</th></tr><tr><td>Soap</td><td></td><td>7</td></tr><tr><td colspan="3" style="padding-top:6px"></td></tr></table>';
  const table = workspace({ stats }).querySelector('[aria-label="Info content"] table')!;
  assert.equal(table.querySelectorAll("col").length, 3);
  const rows = table.querySelectorAll("tr");
  assert.deepEqual(
    Array.from(rows[1].cells, (cell) => cell.textContent),
    ["Soap", "", "7"],
  );
  assert.equal(rows[2].cells[0].colSpan, 3);
  assert.equal(rows[2].cells[0].style.paddingTop, "6px");
});

test("Info retains videos in otherwise empty containers and identifies a missing video", () => {
  const stats = '<div><center><video src="clip.mp4" loop></video></center></div>';
  const resolved = workspace({ stats, resolveResource: () => "/media/clip.mp4" });
  const video = resolved.querySelector('[aria-label="Info content"] video');
  assert.equal(video?.getAttribute("src"), "/media/clip.mp4");
  assert.ok(video?.hasAttribute("loop"));
  const missing = workspace({ stats }).querySelector('[aria-label="Info content"]')!;
  assert.match(missing.textContent, /Video file not found/);
  assert.match(missing.textContent, /clip\.mp4/);
});

test("video resources preserve source order and browser format selection", () => {
  const stats = `<video loop>
    <source src="missing.mp4" type="video/mp4">
    <source src="intro.webm" type="video/webm">
    <source src="intro.mp4" type="video/mp4" media="(width > 300px)">
  </video>`;
  const resources = new QspResources({
    create: (file) => `blob:${(file as File).name}`,
    revoke: () => {},
  });
  resources.replace(["intro.webm", "intro.mp4"].map((name) => [name, new File([], name)] as const));
  resources.prepareMarkup(stats);
  const doc = workspace({ stats, resolveResource: resources.resolve });
  const video = doc.querySelector('[aria-label="Info content"] video')!;
  assert.equal(video.getAttribute("src"), null);
  assert.deepEqual(
    Array.from(video.querySelectorAll("source"), (source) =>
      ["src", "type", "media"].map((attribute) => source.getAttribute(attribute)),
    ),
    [
      ["blob:intro.webm", "video/webm", null],
      ["blob:intro.mp4", "video/mp4", "(width > 300px)"],
    ],
  );
  assert.match(workspace({ stats }).body.textContent, /Video file not found/);
});

test("engine callbacks preserve input mode and report missing restore libraries before resuming", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  let html = 1;
  const api = Object.assign(new EventEmitter(), { readVariable: () => html, id: "modern" });
  const prompts: QspPrompt[] = [];
  const warnings: string[] = [];
  const feedback: unknown[] = [];
  const command = new QspCommandFeedback((...result) => feedback.push(result));
  bindQspEvents({
    api,
    world: {
      resources: new QspResources(),
      saves: { recordLoadWarning: (message: string) => warnings.push(message) },
    },
    command,
    events: {
      input: () => {},
      consumeConsole: () => false,
      dialog: (prompt: QspPrompt) => prompts.push(prompt),
      status: () => {},
    },
  });
  api.emit("input", "<center>Question?<br>Mother &amp; Mum<br><br>Other</center>", () => {});
  html = 0;
  api.emit("input", "Keep <name> &amp; <br> as written", () => {});
  assert.deepEqual(prompts, [
    { kind: "input", text: "Question?\nMother & Mum\n\nOther", engine: "modern" },
    { kind: "input", text: "Keep <name> &amp; <br> as written", engine: "modern" },
  ]);
  let resumed = 0;
  api.emit("open_game", "mod/test.qsp", false, () => {
    assert.deepEqual(warnings, ["Library not found: mod/test.qsp"]);
    resumed++;
  });
  assert.equal(resumed, 1);
  assert.deepEqual(feedback, []);
  command.run(() => api.emit("open_game", "missing.qsp", false, () => resumed++));
  assert.equal(resumed, 2);
  assert.deepEqual(feedback, [[false, "Library not found: missing.qsp"]]);
});

test("a library added after opening the game is found before the command resumes", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  const events: string[] = [];
  const bytes = new Uint8Array([1]).buffer;
  const api = Object.assign(new EventEmitter(), {
    openGame(data: ArrayBuffer, isNewGame: boolean) {
      assert.equal(data, bytes);
      assert.equal(isNewGame, false);
      events.push("open");
    },
  });
  const resources = new QspResources();
  resources.replace([], "/game");
  resources.enterWorld("Nested/story.qsp");
  bindQspEvents({
    api,
    world: { resources },
    command: new QspCommandFeedback(() => {}),
    current: () => true,
    async findResource(root: string, key: string) {
      assert.equal(root, "/game");
      assert.equal(key, "nested/mods/added.qsp");
      events.push("find");
      return "/game/Nested/Mods/Added.qsp";
    },
    async readResource(file: string) {
      assert.equal(file, "/game/Nested/Mods/Added.qsp");
      events.push("read");
      return bytes;
    },
    events: { input: () => {}, status: (message: string) => assert.fail(message) },
  });
  const completion = Promise.withResolvers<void>();
  api.emit("open_game", "Mods\\Added.qsp", false, () => {
    events.push("resume");
    completion.resolve();
  });
  await completion.promise;
  assert.deepEqual(events, ["find", "read", "open", "resume"]);
});

test("console save and load storage errors report failure before resuming the engine", async () => {
  const { bindQspEvents } = await vite.ssrLoadModule("/src/lib/qsp-engine-events.ts");
  const api = new EventEmitter();
  const feedback: unknown[] = [];
  const command = new QspCommandFeedback((...result) => feedback.push(result));
  const unavailable = async () => {
    throw new Error("Storage unavailable");
  };
  const saves = new QspSaveSession(
    "game",
    { readVariable: () => 0, saveGame: () => new Uint8Array([1]).buffer, loadSave: () => {} },
    { get: unavailable, put: unavailable },
    { status: () => {}, showManager: () => {} },
  );
  bindQspEvents({
    api,
    command,
    world: { resources: new QspResources(), saves },
    current: () => true,
    events: { input: () => {} },
  });
  for (const event of ["save_game", "load_save"]) {
    const completion = Promise.withResolvers<void>();
    command.run(() => api.emit(event, "quick.sav", completion.resolve));
    await completion.promise;
  }
  assert.deepEqual(feedback, [
    [false, "Could not save game: Error: Storage unavailable"],
    [false, "Could not load save: Error: Storage unavailable"],
  ]);
});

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

test("the player keeps a running game on open failure and ignores a superseded file read", async (t) => {
  const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
  const wasm = await readFile(new URL(import.meta.resolve("@qsp/engine-modern/qsp-engine.wasm")));
  t.mock.method(globalThis, "fetch", async () => new Response(wasm));
  let player!: ReturnType<typeof import("../src/hooks/use-qsp-player.ts").useQspPlayer>;
  function Player() {
    player = useQspPlayer(false);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const bytes = await readFile(new URL("./fixtures/engine-smoke.qsp", import.meta.url));
  const game = new File([bytes], "first.qsp");
  const slow = new File([bytes], "slow.qsp");
  const read = Promise.withResolvers<ArrayBuffer>();
  t.mock.method(slow, "arrayBuffer", () => read.promise);
  async function select(file: File) {
    await act(() => player.setPendingGame(file));
  }
  function folder(file: File) {
    return player.chooseStoryFolder([file] as unknown as FileList);
  }
  try {
    await act(() => root.render(createElement(Player)));
    await select(game);
    await act(async () => {
      await folder(game);
    });
    assert.ok(player.gameReady);
    const saves = player.saveSession;
    const paths = player.resourcePaths;
    await act(() => player.execute("*pl 'Still playing'"));
    const broken = new File(["not a qsp"], "broken.qsp");
    await select(broken);
    await act(async () => {
      await folder(broken);
    });
    assert.equal(player.saveSession, saves);
    assert.equal(player.resourcePaths, paths);
    assert.equal(player.fileName, "first.qsp");
    assert.match(player.status, /Could not load broken.qsp/);
    assert.ok(player.gameReady);
    assert.match(player.main, /Still playing/);
    await select(slow);
    let pending: Promise<void> | void;
    await act(() => {
      pending = folder(slow);
    });
    const latest = new File([bytes], "latest.qsp");
    await select(latest);
    await act(async () => {
      await folder(latest);
    });
    const latestSession = player.saveSession;
    await act(async () => {
      read.resolve(await game.arrayBuffer());
      await pending;
    });
    assert.equal(player.fileName, latest.name);
    assert.equal(player.saveSession, latestSession);
    assert.notEqual(player.saveSession, saves);

    const canceled = new File([bytes], "canceled.qsp");
    const confirmed = new File([bytes], "confirmed.qsp");
    const slowRead = Promise.withResolvers<ArrayBuffer>();
    t.mock.method(confirmed, "arrayBuffer", () => slowRead.promise);
    await select(confirmed);
    await act(() => {
      pending = folder(confirmed);
    });
    await select(canceled);
    await act(() => player.setPendingGame(null));
    await act(async () => {
      slowRead.resolve(await game.arrayBuffer());
      await pending;
    });
    assert.equal(player.fileName, confirmed.name);
    assert.ok(player.gameReady);
  } finally {
    await act(() => root.unmount());
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  }
});
