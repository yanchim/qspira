import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { vite } from "./helpers/player-environment.ts";

for (const engine of ["legacy", "modern"] as const) {
  test(`${engine} applies display-only actions without replacing any panel text`, async (t) => {
    const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
    const wasm = await readFile(
      new URL(import.meta.resolve(`@qsp/engine-${engine}/qsp-engine.wasm`)),
    );
    t.mock.method(globalThis, "fetch", async () => new Response(wasm));
    let player!: ReturnType<typeof import("../src/hooks/use-qsp-player.ts").useQspPlayer>;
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
    await act(() => player.setEnginePreference(engine));
    await act(() => player.setPendingGame(game));
    await act(async () => {
      await player.chooseStoryFolder([game] as unknown as FileList);
    });
    assert.ok(player.gameReady);
    assert.ok(player.htmlEnabled);
    assert.equal(player.disableScroll, true);
    assert.equal(player.palette?.backgrounds["#002b36"], "var(--background)");
    assert.equal(player.palette?.foregrounds["#839496"], "var(--foreground)");
    const { main, stats, palette } = player;
    await act(() => player.chooseAction(0));
    assert.equal(player.htmlEnabled, false);
    assert.equal(player.palette, palette);
    await act(() => player.chooseAction(0));
    assert.ok(player.htmlEnabled);
    await act(() => player.chooseAction(1));
    assert.equal(player.palette?.backgrounds["#002b36"], undefined);
    assert.equal(player.palette?.foregrounds["#839496"], undefined);
    await act(() => player.chooseAction(2));
    assert.equal(player.disableScroll, false);
    assert.equal(player.main, main);
    assert.equal(player.stats, stats);
  });
}

test("the command field exposes a draft to game actions and submits it once", async (t) => {
  const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
  const wasm = await readFile(new URL(import.meta.resolve("@qsp/engine-modern/qsp-engine.wasm")));
  t.mock.method(globalThis, "fetch", async () => new Response(wasm));
  let player!: ReturnType<typeof import("../src/hooks/use-qsp-player.ts").useQspPlayer>;
  function Player() {
    player = useQspPlayer(false);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  t.after(() => act(() => root.unmount()));
  const bytes = await readFile(new URL("./fixtures/engine-smoke.qsp", import.meta.url));
  const game = new File([bytes], "command.qsp");
  await act(() => root.render(createElement(Player)));
  await act(() => player.setPendingGame(game));
  await act(async () => {
    await player.chooseStoryFolder([game] as unknown as FileList);
  });
  await act(() => player.execute("$usercom = 'tick' & act 'Read draft': *pl $usrtxt"));
  await act(async () => player.updateInput("hello"));
  await act(() => player.chooseAction(player.actions.length - 1));
  assert.match(player.main, /hello/);
  assert.doesNotMatch(player.main, /Tick/);
  await act(() => player.submitInput());
  assert.match(player.main, /Tick 1</);
  await act(() => player.execute("cmdclear"));
  assert.equal(player.userInput, "");
});

test("folder selection retries a failed launch and preserves active games and prompts", async (t) => {
  const { useQspPlayer } = await vite.ssrLoadModule("/src/hooks/use-qsp-player.ts");
  const { toast } = await vite.ssrLoadModule("/src/components/ui/toast.tsx");
  const addToast = t.mock.method(toast, "add");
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
  const broken = new File(["not a qsp"], "broken.qsp");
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
    const multiple = [game, broken] as unknown as FileList;
    await act(() => player.chooseStoryFolder(multiple));
    assert.equal(player.pendingSelection?.kind, "game");
    await act(() => player.setPendingGame(null));
    assert.equal(player.phase, "idle");
    assert.equal(player.resourcePaths.size, 0);
    await act(() => player.chooseStoryFolder(multiple));
    await act(async () => {
      await player.chooseFolderGame(broken);
    });
    assert.equal(player.phase, "error");
    assert.equal(player.fileName, broken.name);
    await act(() => player.chooseStoryFolder(multiple));
    await act(async () => {
      await player.chooseFolderGame(game);
    });
    assert.ok(player.gameReady);
    assert.ok(player.resourcePaths.has(broken.name));
    assert.equal(player.pendingSelection, null);
    const saves = player.saveSession;
    const paths = player.resourcePaths;
    const palette = player.palette;
    const initialStory = player.main;
    const initialStats = player.stats;
    assert.ok(palette);
    await act(() => player.execute("*pl 'Still playing' & pl 'Old status'"));
    assert.equal(player.palette, palette);
    await act(() => player.execute("lcolor = 16711935"));
    assert.equal(player.palette, palette);
    await select(broken);
    await act(async () => {
      await folder(broken);
    });
    assert.equal(player.saveSession, saves);
    assert.equal(player.resourcePaths, paths);
    assert.equal(player.fileName, "first.qsp");
    assert.equal(addToast.mock.calls.at(-1)?.arguments[0].title, "Could not open broken.qsp");
    assert.ok(player.gameReady);
    assert.match(player.main, /Still playing/);
    assert.match(player.stats, /Old status/);

    let closed = 0;
    await act(() => {
      player.openSaveManager("save", () => closed++);
      player.openSaveManager("load", () => closed++);
    });
    const [save, load] = player.saveManagers;
    await act(() => {
      player.closeSaveManager(load);
      player.closeSaveManager(load);
    });
    assert.equal(closed, 1);
    assert.deepEqual(player.saveManagers, [save]);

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
    assert.equal(player.main, initialStory);
    assert.equal(player.stats, initialStats);
    assert.deepEqual(player.palette, palette);
    assert.equal(player.saveSession, latestSession);
    assert.notEqual(player.saveSession, saves);
    await act(() => player.closeSaveManager(save));
    assert.equal(closed, 1);
    assert.deepEqual(player.saveManagers, []);

    const canceled = new File([bytes], "canceled.qsp");
    const confirmed = new File([bytes], "confirmed.qsp");
    const slowRead = Promise.withResolvers<ArrayBuffer>();
    t.mock.method(confirmed, "arrayBuffer", () => slowRead.promise);
    await select(confirmed);
    await act(() => {
      pending = folder(confirmed);
    });
    await select(canceled);
    assert.deepEqual(player.pendingSelection, { kind: "resources", game: canceled });
    await act(() => player.setPendingGame(null));
    assert.equal(player.pendingSelection, null);
    assert.equal(player.fileName, latest.name);
    await act(async () => {
      slowRead.resolve(await game.arrayBuffer());
      await pending;
    });
    assert.equal(player.fileName, confirmed.name);
    assert.ok(player.gameReady);
  } finally {
    await act(() => root.unmount());
  }
});
