import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { vite, window } from "./helpers/player-environment.ts";

const gamePath = "/games/story.qsp";
const original = { gamePath, appData: "/app", folder: "/old" };
const chosen = { ...original, folder: "/new" };
let initial = Promise.withResolvers<typeof original>();
let selection: typeof original | null;
Object.assign(window, {
  qspira: {
    getSaveLocation: () => initial.promise,
    pickSaveFolder: async () => selection,
    resetSaveFolder: async () => ({ ...original, folder: null }),
  },
});
const { useSaveLocation } = await vite.ssrLoadModule(
  "/src/components/qsp-saves/use-save-location.ts",
);

for (const action of ["choose", "reset", "cancel"] as const) {
  test(`a late save location response respects a folder picker ${action}`, async (t) => {
    initial = Promise.withResolvers<typeof original>();
    selection = action === "cancel" ? null : chosen;
    let storage!: import("../src/components/qsp-saves/use-save-location.ts").SaveLocation;
    function Manager() {
      storage = useSaveLocation(gamePath);
      return null;
    }
    const root = createRoot(document.createElement("div"));
    t.after(async () => act(() => root.unmount()));
    await act(() => root.render(createElement(Manager)));
    assert.equal(storage.store, undefined);
    await act(() => (action === "reset" ? storage.useAppStorage() : storage.chooseFolder()));
    await act(async () => {
      if (action === "reset") initial.reject(new Error("Late error"));
      else initial.resolve(original);
    });
    assert.equal(
      storage.detail,
      action === "cancel" ? "/old" : action === "reset" ? "/app" : "/new",
    );
    assert.equal(storage.error, "");
    assert.ok(storage.store);
  });
}
