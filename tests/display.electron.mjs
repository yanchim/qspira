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

async function verifyDisplay() {
  const find = (label) => document.querySelector(`[aria-label="${label}"]`);
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  async function check(condition, message) {
    const deadline = performance.now() + 4000;
    while (!condition()) {
      if (performance.now() >= deadline) throw Error(message);
      await frame();
    }
  }
  await check(() => find("Open Game"), "Toolbar did not mount");
  find("Open Game").click();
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
  await changePalette(2);
  actions[3].click();
  await check(() => panels.every((panel) => panel.scrollTop > 0), "Appended text did not scroll");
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
      await contents.executeJavaScript(`(${verifyDisplay})()`);
      console.log("Display test passed.");
      app.exit(0);
    } catch (error) {
      fail(error);
    }
  });
});
await import("../out/main/index.js");
