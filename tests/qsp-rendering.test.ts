import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import { girlLife } from "../src/lib/qsp-compatibility/girl-life.ts";
import { genericCompatibility } from "../src/lib/qsp-compatibility/index.ts";
import { QspPanel } from "../src/lib/qsp-engine/contracts.ts";
import { parseQspMarkup } from "../src/lib/qsp-markup.ts";
import { qspModPicker } from "../src/lib/qsp-mod-picker.ts";
import { colorKey, readQspPalette } from "../src/lib/qsp-palette.ts";
import { QspResources } from "../src/lib/qsp-resources.ts";
import type { WorkspaceWindowId } from "../src/lib/qsp-workspace-model.ts";
import { vite, window } from "./helpers/player-environment.ts";

const { QspWorkspace } = await vite.ssrLoadModule("/src/components/qsp-workspace.tsx");
const { SoundSettingsProvider } = await vite.ssrLoadModule(
  "/src/components/sound-settings-provider.tsx",
);
function workspace(
  overrides: Record<string, unknown>,
  {
    inlineImage,
    hiddenWindows = [],
  }: {
    inlineImage?: { heading: HTMLTableCellElement; src: string };
    hiddenWindows?: WorkspaceWindowId[];
  } = {},
) {
  const { gameReady = true, phase = "ready", ...screenOverrides } = overrides;
  const screen = {
    main: "Story",
    stats: "",
    actions: [],
    objects: [],
    visible: {},
    resourcePaths: new Set(),
    htmlEnabled: true,
    sceneView: { inlineImage },
    compatibility: girlLife,
    resolveResource: () => undefined,
    ...screenOverrides,
  };
  return new window.DOMParser().parseFromString(
    renderToStaticMarkup(
      createElement(
        SoundSettingsProvider,
        null,
        createElement(QspWorkspace, {
          session: { gameReady, phase, busy: false },
          screen,
          commands: { canChooseAction: gameReady },
          hiddenWindows,
        }),
      ),
    ),
    "text/html",
  );
}

const modPrompt = {
  id: 1,
  kind: "input",
  engine: "legacy",
  text: "input mod name (as for the example image above, input <b>isample</b>)",
} as const;

test("only the Girl Life mod-name input lists libraries in the current mod directory", () => {
  const resources = new QspResources();
  resources.replace(
    ["mod/b.qsp", "mod/a.QSP", "mod/info.txt", "mod/sub/c.qsp", "other.qsp"].map(
      (path) => [path, new File([], path.split("/").at(-1)!)] as const,
    ),
  );
  assert.deepEqual(qspModPicker(modPrompt, girlLife, resources), {
    directory: "mod",
    names: ["a.QSP", "b.qsp"],
  });
  assert.equal(qspModPicker(modPrompt, genericCompatibility, resources), undefined);
  const message = { id: 1, kind: "message", html: true, text: modPrompt.text } as const;
  assert.equal(qspModPicker(message, girlLife, resources), undefined);
  for (const text of ["Are you sure you want to delete this mod?", "Enter a new name"]) {
    assert.equal(qspModPicker({ ...modPrompt, text }, girlLife, resources), undefined);
  }
});

test("the desktop mod picker opens the active world's folder only when requested", async (t) => {
  const resources = new QspResources();
  resources.replace([], "/games");
  resources.enterWorld("episode/glife.qsp");
  const browse = t.mock.fn(async () => "example");
  const picker = qspModPicker(modPrompt, girlLife, resources, browse);
  assert.ok(picker && "browse" in picker);
  assert.equal(browse.mock.callCount(), 0);
  assert.equal(await picker.browse(), "example");
  assert.deepEqual(browse.mock.calls[0].arguments, ["/games", "episode/mod"]);
});

test("game commands and web links use the shadcn link variant while explicit accents stay distinct", () => {
  const main =
    '<a href="exec:go">Go</a> <a href="https://example.org/">Wiki</a>' +
    '<a href="exec:stop" style="color:red">Stop</a> <a name="chapter">Chapter</a>';
  const palette = readQspPalette({
    readVariable: (name) => (name === "lcolor" ? 0xcd5a6a : 0),
    readVariableByKey: () => "",
  });
  const story = workspace({ main, palette }).querySelector('[aria-label="Main"]')!;
  const [go, wiki, stop] = story.querySelectorAll("button, a");
  for (const link of [go, wiki]) {
    assert.equal(link.style.color, "");
    assert.ok(link.classList.contains("text-primary"));
    assert.ok(link.classList.contains("underline"));
  }
  assert.equal(stop.style.color, "red");
  assert.equal(story.querySelector("span")?.style.color, "");
  const fallback = workspace({ main }).querySelector('[aria-label="Main"] button')!;
  assert.ok(fallback.classList.contains("text-primary"));
  assert.ok(fallback.classList.contains("underline"));
});

test("Girl Life theme previews preserve their colors even when they match the active game palette", () => {
  const palette = readQspPalette({
    readVariable: (name) => ({ bcolor: 0x362b00, fcolor: 0x969483 })[name] ?? 0,
    readVariableByKey: () => "",
  });
  const samples = [
    { name: "White", mode: "static", background: "#ffffff", text: "#000000" },
    { name: "Black", mode: "static", background: "#000000", text: "#ffffff" },
    { name: "Solarized Dark", mode: "static", background: "#002b36", text: "#839496" },
    { name: "Tokyo Night", mode: "dynamic", background: "#1a1b26", text: "#c0caf5" },
  ];
  const swatches = samples.map(
    ({ name, mode, background, text }) => `
      <td bgcolor="${background}" style="outline:3px solid red;outline-offset:-3px">
        <a href="exec: $cfg_vars['theme_main_name'] = '${name}' &amp; gs 'themes', 'set_theme', '${name}', '${mode}'" style="color:${text}">${name}</a>
      </td>`,
  );
  const main = `<table><tr>${swatches.join("")}<td bgcolor="#002b36">Ordinary cell</td></tr></table>`;
  const cells = workspace({ main, palette }).querySelectorAll("td");
  for (const [index, { name, background, text }] of samples.entries()) {
    const cell = cells[index];
    const button = cell.querySelector("button");
    assert.equal(button?.textContent, name);
    assert.equal(colorKey(cell.style.backgroundColor), background);
    assert.equal(colorKey(button?.style.color ?? ""), text);
    assert.equal(cell.style.outlineColor, "red");
    assert.equal(cell.style.outlineOffset, "-3px");
  }
  assert.equal(cells[samples.length].style.backgroundColor, "var(--background)");
});

test("Solarized menu rows share a readable link color on the player's alternating surfaces", () => {
  const palette = girlLife.readPalette({
    readVariable: (name) => ({ bcolor: 0x362b00, fcolor: 0x969483, lcolor: 0xd28b26 })[name] ?? 0,
    readVariableByKey: (_name, key) => (key === "table_bg" ? "#073642" : "#054453"),
  } as Parameters<typeof readQspPalette>[0]);
  const rows = ["#073642", "#054453", "#268bd2"].map(
    (color) => `<tr><td bgcolor="${color}"><a href="exec:order">80</a></td></tr>`,
  );
  const main = `<table>${rows.join("")}</table>`;
  const [first, second, other] = workspace({ main, palette }).querySelectorAll("td");
  assert.equal(first.style.backgroundColor, "var(--background)");
  assert.equal(second.style.backgroundColor, "var(--muted)");
  assert.equal(colorKey(other.style.backgroundColor), "#268bd2");
  for (const cell of [first, second]) {
    const link = cell.querySelector("button")!;
    assert.ok(link.classList.contains("text-primary"));
    assert.equal(link.style.color, "");
  }
});

test("a closed status heading keeps subsequent mod actions in source order, including duplicates", () => {
  const link = "<a href=\"exec:gt 'mod_options'\">Mod options</a>";
  const doc = workspace({
    stats: "<a href=\"exec:stat_hide['relations'] = 0\">▽Relationships</a>" + link.repeat(4),
  });
  const buttons = doc.querySelectorAll('[aria-label="Stats content"] button');
  assert.equal(buttons[0].getAttribute("aria-expanded"), "false");
  assert.deepEqual(
    Array.from(buttons, (b) => b.textContent),
    ["Relationships", ...Array(4).fill("Mod options")],
  );
});

test("status meters follow the game's label order, size and fill, preserving complex bars", () => {
  const label = '<td style="font-size:130%"><b>Health</b></td>';
  const bar =
    '<td><table width="90"><tr><td width="55%" bgcolor="#fe640b">55</td><td width="45%"></td></tr></table></td>';
  const stats = `<table><tr>${bar}${label}</tr><tr>${label}${bar}</tr><tr>${label}${bar.replace(">55<", ">55/100<")}</tr></table>`;
  const panel = workspace({ stats }).querySelector('[aria-label="Stats content"]')!;
  const meters = panel.querySelectorAll('[data-slot="progress"]');
  assert.equal(meters.length, 2);
  for (const [index, meter] of Array.from(meters).entries()) {
    const label = meter.querySelector('[data-slot="progress-label"]')!;
    assert.equal(label.querySelector("b")?.textContent, "Health");
    assert.equal(label.classList.contains("@xs:order-last"), index === 0);
    assert.equal(meter.getAttribute("aria-valuenow"), "55");
    assert.equal(meter.getAttribute("aria-valuetext"), "55");
    assert.equal(meter.style.getPropertyValue("--bar-width"), "90px");
    assert.equal(colorKey(meter.style.getPropertyValue("--primary")), "#fe640b");
    assert.equal(meter.style.fontSize, "130%");
  }
  assert.equal(panel.querySelector("table")?.textContent, "55/100");
});

test("media dimensions and inline labels survive the player controls", () => {
  const doc = workspace({
    main:
      '<img src="icon.png" height="96"><a href="exec:go"><img src="images/pc/items/dress.png" height="250"></a>' +
      '<video width="80%" height="200" src="video.mp4"></video><font face="Tahoma" size="+1">Note</font>',
    stats:
      '<table><tr><td><a href="exec:go"><img height="48" src="icon.png" alt="Status"></a></td></tr></table>',
    actions: [{ name: "<center><b>Start</b></center>" }],
    objects: [{ name: '<font color="red"><a href="exec:other">Emergency</a></font>' }],
    resolveResource: (path: string) => "blob:" + path,
    resourcePaths: new Set(["icon.png"]),
  });
  const main = doc.querySelector('[aria-label="Main"]')!;
  assert.equal(main.querySelector("img")?.style.height, "96px");
  assert.equal(main.querySelector("[data-qsp-image-choice] img")?.style.height, "250px");
  assert.equal(main.querySelector("video")?.style.width, "80%");
  assert.equal(main.querySelector("video")?.style.height, "200px");
  assert.equal(main.querySelector("font")?.style.fontFamily, "Tahoma");
  assert.equal(main.querySelector("font")?.style.fontSize, "1.125em");
  assert.equal(doc.querySelector('button[aria-label="Status"]')?.style.width, "62px");
  assert.equal(doc.querySelector('[aria-label="Action list"] button b')?.textContent, "Start");
  const object = doc.querySelector('[aria-label="Object list"] button')!;
  assert.equal(object.querySelector("a,button"), null);
  assert.equal(object.querySelector("span[style]")?.style.color, "red");
});

test("image links remain named controls when their whole icon table has missing resources", () => {
  const stats =
    '<table><tr><td><a href="exec:savegame"><img src="save.png" title="Quick save"></a></td><td><a href="exec:opengame"><img src="load.png" alt="Quick load"></a></td></tr></table>';
  const doc = workspace({ stats });
  const buttons = doc.querySelectorAll('[aria-label="Stats content"] button');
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
  const nav = doc.querySelector('[aria-label="Main"] table')!;
  assert.ok(nav.getAttribute("style")?.includes("#123456"));
  assert.equal(nav.querySelector("button")?.textContent, "Next");
  const icon = doc.querySelector('[aria-label="Stats content"] button span img')!;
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
    doc.querySelector('[aria-label="Action list"] button img')?.getAttribute("alt"),
    "Map",
  );
  const missing = workspace(items);
  assert.equal(missing.querySelector('[aria-label="Object list"] button')?.textContent, "key");
  assert.equal(missing.querySelector('[aria-label="Action list"] button')?.textContent, "1Map");
  const plain = workspace({ actions: [{ name: "<Map>", image: "" }], htmlEnabled: false });
  assert.equal(plain.querySelector('[aria-label="Action list"] button')?.textContent, "1<Map>");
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
  assert.equal(doc.querySelector('[aria-label="Stats"], [aria-label="Actions"]'), null);
  assert.ok(doc.querySelector('[aria-label="Game input"]'));
  const storyOnly = workspace({ visible: { 0: false, 1: false, 2: false, 3: false } });
  assert.equal(storyOnly.querySelector('[aria-label="Game controls"]'), null);
  assert.ok(storyOnly.querySelector('[aria-label="Main"]'));
});

test("window preferences hide each window independently and respect game visibility", () => {
  const scene = {
    stats: "Purse",
    objects: [{ name: "Compass", image: "" }],
    actions: [{ name: "Continue", image: "" }],
    visible: { [QspPanel.INPUT]: true },
  };
  const labels = {
    story: "Main",
    info: "Stats content",
    objects: "Object list",
    choices: "Action list",
    input: "Game input",
  } satisfies Partial<Record<WorkspaceWindowId, string>>;
  for (const id of Object.keys(labels) as (keyof typeof labels)[]) {
    const hidden = workspace(scene, { hiddenWindows: [id] });
    for (const [window, label] of Object.entries(labels)) {
      assert.equal(Boolean(hidden.querySelector(`[aria-label="${label}"]`)), window !== id, label);
    }
  }

  const hiddenByGame = workspace({ ...scene, visible: { [QspPanel.OBJS]: false } });
  assert.equal(hiddenByGame.querySelector('[aria-label="Object list"]'), null);
  assert.equal(hiddenByGame.querySelector('[aria-label="Game input"]'), null);

  const empty = workspace(scene, {
    hiddenWindows: ["story", "info", "objects", "choices", "input"],
  });
  assert.match(empty.body.textContent, /No windows visible/);
});

test("opening a game does not flash empty panels before the engine provides the scene", () => {
  const loading = { gameReady: false, phase: "loading" };
  const info = '[aria-label="Stats"]';
  const choices = '[aria-label="Actions"]';
  const initial = workspace({ ...loading, main: "" });
  assert.ok(!initial.querySelector(`${info}, ${choices}`));
  assert.match(
    initial.querySelector('[aria-label="Main"]')?.textContent ?? "",
    /Opening the story/,
  );

  const stats = "Opening status";
  const shown = workspace({ ...loading, stats, actions: [{ name: "Begin" }] });
  assert.match(shown.querySelector(info)?.textContent ?? "", /Opening status/);
  assert.match(shown.querySelector(choices)?.textContent ?? "", /Begin/);

  const hidden = workspace({ stats, visible: { [QspPanel.STAT]: false } });
  assert.ok(!hidden.querySelector(info));
  const ready = workspace({ stats, visible: { [QspPanel.STAT]: true } });
  assert.match(ready.querySelector(info)?.textContent ?? "", /Opening status/);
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

test("Quick Start keeps one expandable portrait in its overview heading with either table renderer", () => {
  const settings = overviewTable(
    `<tr>${overviewSetting("Umbrella", "No", "umbrella = 1 - umbrella")}</tr>`,
  );
  const character = settings.replace("Advanced Options", "Character Overview");
  assert.equal(girlLife.portraitHeading(parseQspMarkup(settings).body), undefined);
  for (const main of [
    character,
    character.replace("</table></a>", "</table></a> Additional text"),
  ]) {
    const heading = girlLife.portraitHeading(parseQspMarkup(main).body);
    assert.ok(heading);
    const story = workspace({ main }, { inlineImage: { heading, src: "blob:portrait" } });
    const portrait = story.querySelectorAll('button[aria-label="Enlarge character portrait"]');
    assert.equal(portrait.length, 1);
    assert.equal(portrait[0].querySelector("img")?.getAttribute("src"), "blob:portrait");
    assert.match(portrait[0].parentElement!.textContent, /Character Overview/);
    assert.equal(story.querySelector('[role="dialog"]'), null);
  }
});

test("leaving the overview consumes only that VIEW, even when the portrait arrives late", async () => {
  const { useQspSceneView } = await vite.ssrLoadModule("/src/hooks/use-qsp-scene-view.ts");
  let scene!: ReturnType<typeof import("../src/hooks/use-qsp-scene-view.ts").useQspSceneView>;
  function Player({ story, src }: { story: string; src?: string }) {
    scene = useQspSceneView(girlLife, story, true, () => src);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const overview = overviewTable("").replace("Advanced Options", "Character Overview");
  try {
    await act(() => root.render(createElement(Player, { story: overview })));
    await act(() => scene.show("portrait.jpg", "script"));
    await act(() => root.render(createElement(Player, { story: "Themes", src: "blob:portrait" })));
    assert.equal(scene.previewSrc, undefined);
    await act(() => scene.show("portrait.jpg", "script"));
    assert.equal(scene.previewSrc, "blob:portrait");
    await act(() => scene.show("portrait.jpg", "save"));
    assert.equal(scene.previewSrc, undefined);
    await act(() => root.render(createElement(Player, { story: overview, src: "blob:portrait" })));
    assert.equal(scene.inlineImage?.src, "blob:portrait");
  } finally {
    await act(() => root.unmount());
  }
});

test("Girl Life overview keeps authored switch state and fields following a closed section", () => {
  const main = overviewTable(
    "<tr>" +
      overviewSetting("Body", "Hidden", "overview_show_body = 1 - overview_show_body", 12) +
      "</tr><tr>" +
      overviewSetting("Comb", "Yes", "comb = 1 - comb") +
      overviewSetting("Umbrella", "No", "umbrella = 1 - umbrella") +
      "</tr>",
  );
  const story = workspace({ main }).querySelector('[aria-label="Main"]')!;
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
    const story = workspace({ main }).querySelector('[aria-label="Main"]')!;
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
  const story = workspace({ main }).querySelector('[aria-label="Main"]')!;
  assert.ok(story.querySelector('button[aria-label="Change Nickname, current value Yes"]'));
  const other = workspace({ main, compatibility: genericCompatibility }).querySelector(
    '[aria-label="Main"]',
  )!;
  assert.ok(other.querySelector("table"));
  assert.equal(other.querySelector('[aria-label="Change Nickname, current value Yes"]'), null);
});

test("a data table retains its header scope, footer, and linked total", () => {
  const main =
    '<table><thead><tr><th scope="col">Item</th><th scope="col">Cost</th></tr></thead><tbody><tr><td>Soap</td><td>5</td></tr></tbody><tfoot><tr><th scope="row">Total</th><td><a href="exec:total">Details</a></td></tr></tfoot></table>';
  const story = workspace({ main }).querySelector('[aria-label="Main"]')!;
  assert.equal(story.querySelector("thead th")?.getAttribute("scope"), "col");
  assert.equal(story.querySelector('tfoot th[scope="row"]')?.textContent, "Total");
  assert.equal(story.querySelector("tfoot button")?.textContent, "Details");
});

test("an inventory card keeps image-only slot and preview actions even when the placeholder is missing", () => {
  const main =
    '<table><tr><th>Slot</th><th>Preview</th><th>Other</th><th></th></tr><tr><td><a href="exec:slot"><img src="slot.png" alt="Open slot"></a></td><td><a href="exec:preview"><img src="images/pc/items/blank.jpg" alt="Preview slot"></a></td><td></td><td><a href="exec:select">Select</a></td></tr></table>';
  const story = workspace({ main }).querySelector('[aria-label="Main"]')!;
  assert.deepEqual(
    Array.from(story.querySelectorAll("button"), (b) => b.textContent),
    ["Open slot", "Preview slot", "Select"],
  );
});

test("Info tables retain empty columns, spanning spacer rows, and column definitions", () => {
  const stats =
    '<table><colgroup><col><col><col></colgroup><tr><th>Item</th><th>Held</th><th>Cost</th></tr><tr><td>Soap</td><td></td><td>7</td></tr><tr><td colspan="3" style="padding-top:6px"></td></tr></table>';
  const table = workspace({ stats }).querySelector('[aria-label="Stats content"] table')!;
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
  const video = resolved.querySelector('[aria-label="Stats content"] video');
  assert.equal(video?.getAttribute("src"), "/media/clip.mp4");
  assert.ok(video?.hasAttribute("loop"));
  const missing = workspace({ stats }).querySelector('[aria-label="Stats content"]')!;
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
  const video = doc.querySelector('[aria-label="Stats content"] video')!;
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

test("video cancellation keeps the controls available while a decoding failure shows the error", async () => {
  const { QspVideo } = await vite.ssrLoadModule("/src/components/qsp-markup/qsp-video.tsx");
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(() =>
      root.render(
        createElement(
          SoundSettingsProvider,
          null,
          createElement(QspVideo, {
            src: "clip.mp4",
            sources: [],
            path: "clip.mp4",
            autoplay: false,
            loop: false,
          }),
        ),
      ),
    );
    const video = container.querySelector("video")!;
    for (const code of [1, 3]) {
      Object.defineProperty(video, "error", {
        configurable: true,
        value: { code, MEDIA_ERR_ABORTED: 1 },
      });
      await act(() => {
        video.dispatchEvent(new window.Event("error"));
      });
      if (code === 1) assert.equal(container.querySelector("video"), video);
      else assert.match(container.textContent ?? "", /Video cannot be played/);
    }
  } finally {
    await act(() => root.unmount());
  }
});
