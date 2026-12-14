// After build:desktop, run pnpm exec electron tests/display.electron.mjs.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { app, dialog } from "electron";

// Exercise the packaged renderer and its real styles without touching player data.
const profile = mkdtempSync(join(tmpdir(), "qspira-display-"));
app.setPath("userData", profile);
app.setPath("sessionData", profile);
app.dock?.hide();
dialog.showOpenDialog = async () => ({
  canceled: false,
  filePaths: [join(import.meta.dirname, "fixtures/display.qsp")],
});

function displayHelpers() {
  const find = (label) => document.querySelector(`[aria-label="${label}"]`);
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  async function check(condition, message) {
    const deadline = performance.now() + 4000;
    while (!condition()) {
      if (performance.now() >= deadline) throw Error(message);
      await frame();
    }
  }
  const press = (key, shiftKey = false) =>
    document.activeElement.dispatchEvent(
      new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }),
    );
  return { find, frame, check, press };
}

async function verifyDisplay({ find, frame, check, press }) {
  await check(() => find("Open Game"), "Toolbar did not mount");
  await frame();
  if (!press("s") || !press("r")) throw Error("Save and Load must wait for a game");
  press("o");
  await check(
    () =>
      find("Main")?.querySelector("b") &&
      find("Stats content")?.querySelector("[data-slot=progress-track]"),
    "Fixture did not load",
  );
  const main = find("Main");
  const panels = [find("Main content"), find("Stats content")];
  const actions = find("Action list").querySelectorAll("button");
  const style = (element) => getComputedStyle(element);
  const link = () => main.querySelector("button");
  const text = main.querySelector("b");
  const reference = document.createElement("span");
  reference.style.color = "var(--primary)";
  document.body.append(reference);
  await document.fonts.ready;
  for (const dark of [true, false]) {
    document.documentElement.classList.toggle("dark", dark);
    await frame();
    await check(
      () =>
        !main.style.backgroundColor &&
        style(text).color === style(document.body).color &&
        style(link()).textDecorationLine === "underline" &&
        style(link()).color === style(reference).color,
      "Expected player surfaces and primary links",
    );
    await check(
      () =>
        style(text).fontFamily.includes("Geist") &&
        style(text).fontSize === "15px" &&
        style(text).lineHeight === "28px" &&
        style(actions[0]).fontFamily === style(text).fontFamily,
      "Game defaults overrode the player typography",
    );
    const track = document.querySelector("[data-slot=progress-track]");
    await check(
      () => style(track.firstElementChild).backgroundColor === "rgb(254, 100, 11)",
      "Status meter lost its size or fill",
    );
  }
  const table = main.querySelector("table");
  const frameBox = table.parentElement;
  const container = frameBox.parentElement;
  for (const width of [360, 688, 960]) {
    container.style.width = width + "px";
    await frame();
    if (frameBox.scrollWidth > frameBox.clientWidth || frameBox.offsetWidth > width)
      throw Error("Fixed-width menu overflowed at " + width);
    if (table.offsetWidth !== Math.min(800, frameBox.clientWidth))
      throw Error("The table did not respect its preferred width at " + width);
    for (const index of [1, 4]) {
      const range = document.createRange();
      range.selectNodeContents(table.rows[0].cells[index]);
      if (range.getBoundingClientRect().height > parseFloat(style(table).lineHeight) * 1.5)
        throw Error("The menu split a price across lines at " + width);
    }
  }
  container.style.removeProperty("width");
  const stats = panels[1].parentElement;
  const meters = Array.from(stats.querySelectorAll("[data-slot=progress]"));
  if (meters.length !== 4) throw Error("Expected all four status meters");
  for (const width of [158, 243, 340, 440]) {
    stats.style.width = width + "px";
    await frame();
    for (const [i, meter] of meters.entries()) {
      const track = meter.querySelector("[data-slot=progress-track]").getBoundingClientRect();
      const label = meter.querySelector("[data-slot=progress-label]").getBoundingClientRect();
      const value = meter.querySelector("span:not([data-slot])");
      const range = document.createRange();
      range.selectNodeContents(value);
      if (range.getClientRects().length !== 1 || meter.scrollWidth > meter.clientWidth)
        throw Error("Status value wrapped or overflowed at " + width);
      if (width < 440) {
        if (
          track.width !== meter.clientWidth ||
          track.top < label.bottom ||
          label.right > value.getBoundingClientRect().left
        )
          throw Error("Expected label and value above a full-width track at " + width);
      } else if (
        i === 3
          ? track.width !== 90 || label.right > track.left
          : track.width !== 200 || label.left < track.right
      ) {
        throw Error("Wide meters lost the game's label placement or bar width");
      }
    }
  }
  stats.style.removeProperty("width");
  await frame();
  const hints = () => document.querySelectorAll("[data-qsp-link-hints] kbd");
  const switchPanel = (key, label) => {
    press(key, true);
    const viewport = find(label);
    if (document.activeElement !== viewport) throw Error("Expected focus on " + label);
    const ring = getComputedStyle(viewport.parentElement, "::after");
    if (
      ring.borderRadius !== style(find("Player workspace")).borderRadius ||
      ring.pointerEvents !== "none" ||
      (viewport.matches(":focus-visible") && !parseFloat(ring.borderTopWidth))
    )
      throw Error("Expected a rounded, non-interactive focus border on " + label);
  };
  press("F", true);
  await check(() => hints().length === 3, "Expected two links and one object");
  for (const key of hints()) {
    if (key.scrollWidth > key.clientWidth || key.scrollHeight > key.clientHeight)
      throw Error("Keyboard hint content was clipped");
  }
  press("Escape");
  await check(() => !hints().length, "Escape did not dismiss link hints");
  switchPanel("J", "Action list");
  switchPanel("L", "Stats content");
  switchPanel("K", "Main content");
  switchPanel("L", "Object list");
  const objects = find("Object list");
  const focusRing = () => getComputedStyle(objects.parentElement, "::after");
  await check(() => focusRing().opacity === "0", "Panel focus border did not fade");
  if (document.activeElement !== objects) throw Error("Fading the border moved focus");
  // Window deactivation fires focusout without moving focus to another element.
  objects.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  objects.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  if (focusRing().opacity !== "0")
    throw Error("Restoring the window brought back the focus border");
  press("f");
  await check(() => hints().length === 1, "Expected only the object hint");
  const objectText = objects.querySelector("button > span").getBoundingClientRect();
  if (hints()[0].getBoundingClientRect().left < objectText.right)
    throw Error("The keyboard hint covered the object name");
  if (press("s")) throw Error("Save was not handled by hint mode");
  switchPanel("H", "Main content");
  await check(() => !hints().length, "Changing panels did not dismiss link hints");
  table.style.minWidth = "1500px";
  press("l");
  await check(() => frameBox.scrollLeft === 64, "Expected horizontal scrolling inside the table");
  press("h");
  await check(() => frameBox.scrollLeft === 0, "Expected to return to the left edge");
  table.style.removeProperty("min-width");
  await frame();
  await frame();
  press("f");
  await check(() => hints().length === 2, "Expected only the two story links");
  for (const key of ["o", "r", "1", "j", "g", "Enter", " "]) {
    if (press(key)) throw Error("Hint mode did not consume " + key);
  }
  await frame();
  if (hints().length !== 2 || document.querySelector('[role="dialog"]'))
    throw Error("An unmatched key interrupted link selection");
  const target = link().getBoundingClientRect();
  const hint = Array.from(hints()).find((element) => {
    const box = element.getBoundingClientRect();
    return Math.abs(box.left - target.left) < 20 && Math.abs(box.top - target.top) < 20;
  });
  if (!hint) throw Error("Missing hint for Continue");
  press(hint.textContent.toLowerCase());
  await check(
    () => !hints().length && main.textContent.includes("123") && !actions[0].disabled,
    "The hint did not execute the original QSP link",
  );
  actions[0].click();
  await check(() => main.textContent.includes("<b>Story</b>"), "USEHTML was not disabled");
  actions[0].click();
  await check(() => main.querySelector("b"), "USEHTML was not restored");
  async function changePalette(index) {
    actions[index].click();
    // Link color is stable now. Wait for React to process the command before the next click.
    await frame();
    await check(() => !actions[3].disabled, "The game did not finish changing colors");
    if (style(link()).color !== style(reference).color)
      throw Error("Game colors replaced the primary link style");
  }
  await changePalette(1);
  actions[3].click();
  await check(
    () => panels.every((panel) => panel.scrollHeight > panel.clientHeight),
    "Descriptions did not grow",
  );
  await frame();
  if (panels.some((panel) => panel.scrollTop)) throw Error("DISABLESCROLL was ignored");
  panels[0].focus();
  press("j");
  await check(() => panels[0].scrollTop === 64, "Expected Main to scroll down");
  if (panels[1].scrollTop) throw Error("Expected only Main to scroll");
  press("k");
  await check(() => !panels[0].scrollTop, "Expected Main to return to the top");
  const half = Math.round(panels[0].clientHeight / 2);
  press("d");
  await check(() => panels[0].scrollTop === half, "Expected half a page down");
  press("u");
  await check(() => !panels[0].scrollTop, "Expected half a page up");
  press("G", true);
  await check(
    () => panels[0].scrollHeight - panels[0].clientHeight - panels[0].scrollTop < 1,
    "Expected G to scroll to the bottom",
  );
  await frame();
  press("g");
  press("g");
  await check(() => !panels[0].scrollTop, "Expected gg to return to the top");
  if (panels[1].scrollTop) throw Error("Paging also moved Stats");
  await changePalette(2);
  actions[3].click();
  await check(() => panels.every((panel) => panel.scrollTop > 0), "Appended text did not scroll");
}

async function verifySaveRestore({ find, check, press }) {
  const dialog = () => document.querySelector('[role="dialog"]');
  const toggle = () => find("Action list").querySelector("button");
  async function open(key, title) {
    await check(() => !toggle().disabled, "Expected the player to be ready");
    press(key);
    await check(() => dialog()?.textContent.includes(title), "Expected " + title);
    if (!press("o")) throw Error("Open intercepted a key inside the save manager");
  }
  await open("s", "Save game");
  const save = () => dialog().querySelector('button[type="submit"]:enabled');
  await check(save, "Save storage did not become available");
  save().click();
  await check(() => !dialog(), "The save manager did not close after saving");
  toggle().click();
  await check(
    () => find("Main").textContent.includes("<b>Story</b>"),
    "Expected a change after saving",
  );

  await open("r", "Load game");
  const load = () =>
    Array.from(find("Saves").querySelectorAll("button")).find(
      (button) => button.textContent === "Load",
    );
  await check(load, "The new save was missing from the list");
  load().click();
  await check(() => !dialog(), "The save manager did not close after loading");
  await check(
    () =>
      find("Main")?.querySelector("b")?.textContent === "Story" &&
      find("Main").textContent.includes("More story"),
    "Loading did not restore the saved story in HTML mode",
  );
}

async function verifyStackedScrolling({ find, check, press }) {
  const workspace = find("Player workspace");
  await check(() => {
    const main = find("Main content");
    return (
      main &&
      workspace.scrollHeight > workspace.clientHeight &&
      main.scrollHeight === main.clientHeight
    );
  }, "Expected the workspace to own the scroll range");
  find("Main content").focus({ preventScroll: true });
  workspace.scrollTop = 0;
  press("j");
  await check(() => workspace.scrollTop === 64, "Expected j to scroll the stacked workspace");
  press("G", true);
  await check(
    () => workspace.scrollHeight - workspace.clientHeight - workspace.scrollTop < 1,
    "Expected G to reach the end of the stacked workspace",
  );
}

function fail(error) {
  console.error(error);
  app.exit(1);
}
setTimeout(() => fail("Display test timed out"), 25000);
app.once("browser-window-created", (_event, win) => {
  win.show = () => {};
  win.setContentSize(1240, 740);
  const contents = win.webContents;
  contents.setBackgroundThrottling(false);
  contents.once("did-finish-load", async () => {
    try {
      await contents.insertCSS("* { transition: none !important; }");
      const run = (test) => contents.executeJavaScript(`(${test})((${displayHelpers})())`);
      await run(verifyDisplay);
      await run(verifySaveRestore);
      win.setContentSize(880, 670);
      await run(verifyStackedScrolling);
      console.log("Display test passed.");
      app.exit(0);
    } catch (error) {
      fail(error);
    }
  });
});
await import("../out/main/index.js");
