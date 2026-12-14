import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import type { QspPlayer } from "../src/hooks/use-qsp-player.ts";
import { vite } from "./helpers/player-environment.ts";

test("engine preference persists across mounts and falls back when storage is unavailable", async (t) => {
  const { useQspEnginePreference } = await vite.ssrLoadModule(
    "/src/hooks/use-qsp-engine-preference.ts",
  );
  let engine!: QspPlayer["engine"];
  function Picker() {
    engine = useQspEnginePreference();
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const mount = (key: string) => act(() => root.render(createElement(Picker, { key })));
  t.after(async () => {
    await act(() => root.unmount());
    localStorage.removeItem("qspira-engine");
  });

  localStorage.setItem("qspira-engine", "unknown");
  await mount("invalid");
  assert.equal(engine.preference, "auto");
  await act(() => engine.setPreference("legacy"));
  await mount("saved");
  assert.equal(engine.preference, "legacy");

  const denied = () => {
    throw new Error("Storage disabled");
  };
  t.mock.method(localStorage, "getItem", denied);
  t.mock.method(localStorage, "setItem", denied);
  await mount("blocked");
  assert.equal(engine.preference, "auto");
  await act(() => engine.setPreference("modern"));
  assert.equal(engine.preference, "modern");
});

for (const engine of ["legacy", "modern"] as const) {
  test(`${engine} applies display-only actions without replacing any panel text`, async (t) => {
    const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
    const wasm = await readFile(
      new URL(import.meta.resolve(`@qsp/engine-${engine}/qsp-engine.wasm`)),
    );
    t.mock.method(globalThis, "fetch", async () => new Response(wasm));
    let player!: QspPlayer;
    function Player() {
      player = useQspPlayer(false);
      return null;
    }
    const root = createRoot(document.createElement("div"));
    t.after(async () => {
      await act(() => root.unmount());
      localStorage.removeItem("qspira-engine");
    });
    const bytes = await readFile(new URL("./fixtures/display.qsp", import.meta.url));
    const game = new File([bytes], "display.qsp");
    await act(() => root.render(createElement(Player)));
    await act(() => player.engine.setPreference(engine));
    await act(() => player.selection.setPendingGame(game));
    await act(async () => {
      await player.selection.chooseStoryFolder([game] as unknown as FileList);
    });
    assert.ok(player.session.gameReady);
    assert.ok(player.screen.htmlEnabled);
    assert.equal(player.screen.disableScroll, true);
    assert.equal(player.screen.palette?.backgrounds["#002b36"], "var(--background)");
    assert.equal(player.screen.palette?.foregrounds["#839496"], "var(--foreground)");
    const { main, stats, palette } = player.screen;
    await act(() => player.commands.chooseAction(0));
    assert.equal(player.screen.htmlEnabled, false);
    assert.equal(player.screen.palette, palette);
    await act(() => player.commands.chooseAction(0));
    assert.ok(player.screen.htmlEnabled);
    await act(() => player.commands.chooseAction(1));
    assert.equal(player.screen.palette?.backgrounds["#002b36"], undefined);
    assert.equal(player.screen.palette?.foregrounds["#839496"], undefined);
    await act(() => player.commands.chooseAction(2));
    assert.equal(player.screen.disableScroll, false);
    assert.equal(player.screen.main, main);
    assert.equal(player.screen.stats, stats);
  });
}

test("the command field exposes a draft to game actions and submits it once", async (t) => {
  const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
  const wasm = await readFile(new URL(import.meta.resolve("@qsp/engine-modern/qsp-engine.wasm")));
  t.mock.method(globalThis, "fetch", async () => new Response(wasm));
  let player!: QspPlayer;
  function Player() {
    player = useQspPlayer(false);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  t.after(() => act(() => root.unmount()));
  const bytes = await readFile(new URL("./fixtures/engine-smoke.qsp", import.meta.url));
  const game = new File([bytes], "command.qsp");
  await act(() => root.render(createElement(Player)));
  await act(() => player.selection.setPendingGame(game));
  await act(async () => {
    await player.selection.chooseStoryFolder([game] as unknown as FileList);
  });
  await act(() => player.commands.execute("$usercom = 'tick' & act 'Read draft': *pl $usrtxt"));
  await act(async () => player.commands.updateInput("hello"));
  await act(() => player.commands.chooseAction(player.screen.actions.length - 1));
  assert.match(player.screen.main, /hello/);
  assert.doesNotMatch(player.screen.main, /Tick/);
  await act(() => player.commands.submitInput());
  assert.match(player.screen.main, /Tick 1</);
  await act(() => player.commands.execute("cmdclear"));
  assert.equal(player.commands.userInput, "");
});

test("folder selection retries a failed launch and preserves active games and prompts", async (t) => {
  const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
  const { toast } = await vite.ssrLoadModule("/src/components/ui/toast.tsx");
  const addToast = t.mock.method(toast, "add");
  const wasm = await readFile(new URL(import.meta.resolve("@qsp/engine-modern/qsp-engine.wasm")));
  t.mock.method(globalThis, "fetch", async () => new Response(wasm));
  let player!: QspPlayer;
  function Player() {
    player = useQspPlayer(false);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const bytes = await readFile(new URL("./fixtures/engine-smoke.qsp", import.meta.url));
  const game = new File([bytes], "first.qsp");
  const broken = new File(["not a qsp"], "broken.qsp");
  const slow = new File([bytes], "slow.qsp");
  const read = Promise.withResolvers<ArrayBuffer>();
  t.mock.method(slow, "arrayBuffer", () => read.promise);
  async function select(file: File) {
    await act(() => player.selection.setPendingGame(file));
  }
  function folder(file: File) {
    return player.selection.chooseStoryFolder([file] as unknown as FileList);
  }
  try {
    await act(() => root.render(createElement(Player)));
    const multiple = [game, broken] as unknown as FileList;
    await act(() => player.selection.chooseStoryFolder(multiple));
    assert.equal(player.selection.pendingSelection?.kind, "game");
    await act(() => player.selection.setPendingGame(null));
    assert.equal(player.session.phase, "idle");
    assert.equal(player.screen.resourcePaths.size, 0);
    await act(() => player.selection.chooseStoryFolder(multiple));
    await act(async () => {
      await player.selection.chooseFolderGame(broken);
    });
    assert.equal(player.session.phase, "error");
    assert.equal(player.session.fileName, broken.name);
    await act(() => player.selection.chooseStoryFolder(multiple));
    await act(async () => {
      await player.selection.chooseFolderGame(game);
    });
    assert.ok(player.session.gameReady);
    assert.ok(player.screen.resourcePaths.has(broken.name));
    assert.equal(player.selection.pendingSelection, null);
    assert.equal(player.commands.canChooseAction, true);
    const saves = player.session.saveSession;
    const paths = player.screen.resourcePaths;
    const palette = player.screen.palette;
    const initialStory = player.screen.main;
    const initialStats = player.screen.stats;
    assert.ok(palette);
    await act(() => player.commands.execute("*pl 'Still playing' & pl 'Old status'"));
    assert.equal(player.screen.palette, palette);
    await act(() => player.commands.execute("lcolor = 16711935"));
    assert.equal(player.screen.palette, palette);
    await act(() => player.commands.execute("msg 'Continue?' & *pl 'Resumed'"));
    const message = player.prompts.dialog;
    assert.equal(message?.kind, "message");
    assert.equal(player.commands.canChooseAction, false);
    await select(broken);
    await act(async () => {
      await folder(broken);
    });
    assert.equal(player.session.saveSession, saves);
    assert.equal(player.screen.resourcePaths, paths);
    assert.equal(player.session.fileName, "first.qsp");
    assert.equal(addToast.mock.calls.at(-1)?.arguments[0].title, "Could not open broken.qsp");
    assert.ok(player.session.gameReady);
    assert.match(player.screen.main, /Still playing/);
    assert.match(player.screen.stats, /Old status/);
    assert.equal(player.prompts.dialog, message);
    await act(() => player.prompts.executeMessageLink("*pl 'Followed link'"));
    assert.equal(player.prompts.dialog, null);
    assert.match(player.screen.main, /Resumed.*Followed link/s);
    assert.equal(player.commands.canChooseAction, true);

    let closed = 0;
    await act(() => {
      player.prompts.openSaveManager("save", () => closed++);
      player.prompts.openSaveManager("load", () => closed++);
    });
    assert.equal(player.commands.canChooseAction, false);
    const [save, load] = player.prompts.saveManagers;
    await act(() => {
      player.prompts.closeSaveManager(load);
      player.prompts.closeSaveManager(load);
    });
    assert.equal(closed, 1);
    assert.deepEqual(player.prompts.saveManagers, [save]);
    assert.equal(player.commands.canChooseAction, false);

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
    const latestSession = player.session.saveSession;
    await act(async () => {
      read.resolve(await game.arrayBuffer());
      await pending;
    });
    assert.equal(player.session.fileName, latest.name);
    assert.equal(player.screen.main, initialStory);
    assert.equal(player.screen.stats, initialStats);
    assert.deepEqual(player.screen.palette, palette);
    assert.equal(player.session.saveSession, latestSession);
    assert.notEqual(player.session.saveSession, saves);
    await act(() => player.prompts.closeSaveManager(save));
    assert.equal(closed, 1);
    assert.deepEqual(player.prompts.saveManagers, []);
    assert.equal(player.commands.canChooseAction, true);

    const canceled = new File([bytes], "canceled.qsp");
    const confirmed = new File([bytes], "confirmed.qsp");
    const slowRead = Promise.withResolvers<ArrayBuffer>();
    t.mock.method(confirmed, "arrayBuffer", () => slowRead.promise);
    await select(confirmed);
    await act(() => {
      pending = folder(confirmed);
    });
    await select(canceled);
    assert.deepEqual(player.selection.pendingSelection, { kind: "resources", game: canceled });
    assert.equal(player.commands.canChooseAction, false);
    await act(() => player.selection.setPendingGame(null));
    assert.equal(player.selection.pendingSelection, null);
    assert.equal(player.commands.canChooseAction, true);
    assert.equal(player.session.fileName, latest.name);
    await act(async () => {
      slowRead.resolve(await game.arrayBuffer());
      await pending;
    });
    assert.equal(player.session.fileName, confirmed.name);
    assert.ok(player.session.gameReady);
  } finally {
    await act(() => root.unmount());
  }
});
