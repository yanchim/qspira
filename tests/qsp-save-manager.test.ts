import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import type { QspSaveStore } from "../src/lib/qsp-save-store.ts";
import type { QspSaveInfo } from "../src/shared/save-slots.ts";
import { vite } from "./helpers/player-environment.ts";

const { useSaveManager } = await vite.ssrLoadModule(
  "/src/components/qsp-saves/use-save-manager.ts",
);
const { toast } = await vite.ssrLoadModule("/src/components/ui/toast.tsx");
const entry = (name: string) => ({ name, updatedAt: 0 });

function manager(t: TestContext) {
  t.mock.method(toast, "add", () => "test");
  let current!: ReturnType<
    typeof import("../src/components/qsp-saves/use-save-manager.ts").useSaveManager
  >;
  function Manager({ store }: { store: Partial<QspSaveStore> }) {
    current = useSaveManager({ game: "story", storage: { store }, onSave: assert.fail });
    return null;
  }
  const root = createRoot(document.createElement("div"));
  t.after(async () => act(() => root.unmount()));
  return {
    render: (store: Partial<QspSaveStore>) =>
      act(async () => {
        root.render(createElement(Manager, { store }));
      }),
    get state() {
      return current;
    },
  };
}

test("late save lists cannot replace a new folder or block a retry", async (t) => {
  const ui = manager(t);
  const old = Promise.withResolvers<QspSaveInfo[]>();
  await ui.render({ list: () => old.promise });
  assert.ok(ui.state.loading);
  let failed = false;
  await ui.render({
    list: async () => {
      if (!failed) {
        failed = true;
        throw new Error("Folder unavailable");
      }
      return [entry("new.sav")];
    },
  });
  assert.equal(ui.state.listFailed, true);
  assert.equal(ui.state.error, "Folder unavailable");
  await act(() => ui.state.retry());
  await act(async () => old.resolve([entry("old.sav")]));
  assert.deepEqual(ui.state.entries, [entry("new.sav")]);
  assert.equal(ui.state.error, "");
  assert.ok(!ui.state.loading && !ui.state.listFailed);
});

test("import confirmation retries the original bytes only in the selected store", async (t) => {
  const ui = manager(t);
  const calls: unknown[] = [];
  const file = new File(["data"], "quick.sav");
  const store = {
    list: async () => [entry(file.name)],
    put: async (game: string, name: string, data: ArrayBuffer, overwrite?: boolean) => {
      calls.push([game, name, data, overwrite]);
      if (!overwrite) throw new DOMException("Already exists", "ConstraintError");
    },
  };
  await ui.render(store);
  await act(() => ui.state.importFile(file));
  assert.equal(ui.state.confirmation?.kind, "overwrite");
  await act(() => ui.state.confirm());
  const bytes = await file.arrayBuffer();
  assert.deepEqual(calls, [
    ["story", file.name, bytes, false],
    ["story", file.name, bytes, true],
  ]);
  assert.equal(ui.state.confirmation, null);
  await act(() => ui.state.selectOverwrite(file.name));
  await ui.render({ list: async () => [] });
  assert.equal(ui.state.confirmation, null);
  await ui.render(store);
  assert.equal(ui.state.confirmation, null);
});

test("a late import refresh cannot displace the active folder's listing", async (t) => {
  const ui = manager(t);
  const write = Promise.withResolvers<void>();
  const listing = Promise.withResolvers<QspSaveInfo[]>();
  await ui.render({ list: async () => [entry("old.sav")], put: () => write.promise });
  let importing!: Promise<void>;
  await act(async () => {
    importing = ui.state.importFile(new File(["data"], "other.sav"));
  });
  await ui.render({ list: () => listing.promise });
  await act(async () => {
    write.resolve();
    await importing;
  });
  await act(async () => listing.resolve([entry("new.sav")]));
  assert.deepEqual(ui.state.entries, [entry("new.sav")]);
  assert.equal(ui.state.loading, false);
});

test("retrying a partial batch deletion skips already deleted files", async (t) => {
  const ui = manager(t);
  const names = ["a.sav", "b.sav", "c.sav"];
  const calls: string[] = [];
  const remaining = new Set(names);
  await ui.render({
    list: async () => Array.from(remaining, entry),
    delete: async (_game, name) => {
      calls.push(name);
      if (calls.length === 2) throw new Error("Access denied");
      remaining.delete(name);
    },
  });
  await act(() => ui.state.selectDelete(names));
  await act(() => ui.state.confirm());
  assert.match(ui.state.error, /Deleted 1 of 3 saves. Access denied/);
  await act(() => ui.state.confirm());
  assert.deepEqual(calls, ["a.sav", "b.sav", "b.sav", "c.sav"]);
  assert.equal(ui.state.confirmation, null);
  assert.equal(ui.state.error, "");
});
