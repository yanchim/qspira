import assert from "node:assert/strict";
import test from "node:test";

import type { WorkspaceModelInput, WorkspaceNodeInput } from "react-resizable-panels";

import {
  createWorkspaceModel,
  type PanelPositions,
  restoreWorkspaceModel,
  type WorkspacePane,
} from "../src/lib/qsp-workspace-model.ts";
import { readWorkspaceModel, saveWorkspaceModel } from "../src/lib/qsp-workspace-preferences.ts";
import {
  keepHiddenWorkspacePanels,
  projectWorkspaceModel,
} from "../src/lib/qsp-workspace-visibility.ts";

const allVisible = { story: true, info: true, objects: true, choices: true };
const sizes = { left: 256, right: 288, top: 168, bottom: 192 };
const controlsBelowPositions: PanelPositions = {
  left: [],
  right: ["info"],
  top: [],
  bottom: ["objects", "choices"],
};

function tabGroups(node: WorkspaceNodeInput<WorkspacePane>): WorkspacePane[][] {
  return node.type === "split"
    ? node.children.flatMap(tabGroups)
    : [node.tabs.map(({ data }) => data)];
}

test("the first-run layout places the two descriptions and the lists like QSP Classic", () => {
  const { root } = readWorkspaceModel();
  assert.equal(root.type, "split");
  assert.equal(root.orientation, "horizontal");
  const [center, right] = root.children;
  assert.equal(center.type, "split");
  assert.equal(center.orientation, "vertical");
  const [main, bottom] = center.children;
  assert.deepEqual(tabGroups(main), [["story"]]);
  assert.equal(bottom.type, "split");
  assert.equal(bottom.orientation, "horizontal");
  assert.deepEqual(tabGroups(bottom), [["choices"], ["info"]]);
  assert.deepEqual(tabGroups(right), [["objects"]]);
});

test("the workspace projects game visibility and labels the command pane", () => {
  const preset = createWorkspaceModel(controlsBelowPositions, sizes);
  const projected = projectWorkspaceModel(
    preset,
    { ...allVisible, info: false, objects: false },
    true,
  );
  assert.ok(projected);
  assert.deepEqual(tabGroups(projected.root), [["story"], ["choices"]]);
  assert.match(JSON.stringify(projected), /"title":"Input"/);
  assert.deepEqual(tabGroups(preset.root), [["story"], ["objects"], ["choices"], ["info"]]);
});

test("restoring a hidden side pane preserves a native tab merge", () => {
  const preset = createWorkspaceModel(controlsBelowPositions, sizes);
  const visibility = { ...allVisible, info: false };
  const next = projectWorkspaceModel(preset, visibility, false);
  assert.ok(next);
  assert.equal(next.root.type, "split");
  const [story, bottom] = next.root.children;
  assert.equal(bottom.type, "split");
  const [objects, choices] = bottom.children;
  assert.equal(objects.type, "tabset");
  assert.equal(choices.type, "tabset");
  const merged = { ...choices, tabs: [...choices.tabs, ...objects.tabs] };
  const moved = { ...next, root: { ...next.root, children: [story, merged] } };

  const full = keepHiddenWorkspacePanels(moved, preset, visibility);
  assert.deepEqual(tabGroups(full.root), [["story"], ["choices", "objects"], ["info"]]);
  const projection = projectWorkspaceModel(full, visibility, false);
  assert.ok(projection);
  assert.deepEqual(tabGroups(projection.root), [["story"], ["choices", "objects"]]);
  assert.equal(full.root.type, "split");
  assert.equal(full.root.orientation, "horizontal");

  const restored = restoreWorkspaceModel(JSON.parse(JSON.stringify(full)));
  assert.ok(restored);
  assert.deepEqual(tabGroups(restored.root), [["story"], ["choices", "objects"], ["info"]]);
});

test("a game-hidden tab returns in its group after another tab is selected", () => {
  const preset = createWorkspaceModel(controlsBelowPositions, sizes);
  const model = projectWorkspaceModel(preset, allVisible, false);
  assert.ok(model);
  const root = model.root;
  assert.equal(root.type, "split");
  const [center, info] = root.children;
  assert.equal(center.type, "split");
  assert.equal(info.type, "tabset");
  const [story, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const [objects, choices] = bottom.children;
  assert.equal(objects.type, "tabset");
  assert.equal(choices.type, "tabset");
  const grouped: WorkspaceModelInput<WorkspacePane> = {
    version: 1,
    root: {
      ...root,
      children: [story, { ...choices, tabs: [...choices.tabs, ...info.tabs, ...objects.tabs] }],
    },
  };
  const visibility = { ...allVisible, info: false };
  const next = projectWorkspaceModel(grouped, visibility, false);
  assert.ok(next);
  const modelWithHidden = keepHiddenWorkspacePanels(next, grouped, visibility);
  assert.deepEqual(tabGroups(modelWithHidden.root), [["story"], ["choices", "info", "objects"]]);
});

test("dragging a tab out of a group leaves a hidden neighboring pane in its dock", () => {
  const { root } = readWorkspaceModel();
  assert.equal(root.type, "split");
  const [center, objects] = root.children;
  assert.equal(center.type, "split");
  assert.equal(objects.type, "tabset");
  const [main, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const [actions, stats] = bottom.children;
  assert.equal(actions.type, "tabset");
  const previous: WorkspaceModelInput<WorkspacePane> = {
    version: 1,
    root: {
      ...center,
      children: [
        main,
        { ...bottom, children: [{ ...actions, tabs: [...actions.tabs, ...objects.tabs] }, stats] },
      ],
    },
  };
  const next: WorkspaceModelInput<WorkspacePane> = {
    version: 1,
    root: {
      ...center,
      children: [{ type: "split", orientation: "horizontal", children: [objects, main] }, actions],
    },
  };
  const saved = keepHiddenWorkspacePanels(next, previous, { ...allVisible, info: false });
  assert.equal(saved.root.type, "split");
  assert.equal(saved.root.orientation, "vertical");
  assert.deepEqual(tabGroups(saved.root.children[1]), [["choices"], ["info"]]);
});

test("moving the last visible bottom tab leaves the hidden tab beside Main", () => {
  const previous = readWorkspaceModel();
  const { root } = previous;
  assert.equal(root.type, "split");
  const [center, objects] = root.children;
  assert.equal(center.type, "split");
  assert.equal(objects.type, "tabset");
  const [main, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const [actions] = bottom.children;
  assert.equal(actions.type, "tabset");

  const merged = { ...objects, tabs: [...objects.tabs, ...actions.tabs] };
  const next = { ...previous, root: { ...root, children: [main, merged] } };
  const visibility = { ...allVisible, info: false };
  const saved = keepHiddenWorkspacePanels(next, previous, visibility);
  const restored = restoreWorkspaceModel(JSON.parse(JSON.stringify(saved)));
  assert.ok(restored);
  assert.equal(restored.root.type, "split");
  const [restoredCenter, right] = restored.root.children;
  assert.equal(restoredCenter.type, "split");
  assert.equal(restoredCenter.orientation, "vertical");
  assert.deepEqual(tabGroups(restoredCenter), [["story"], ["info"]]);
  assert.equal(restoredCenter.children[1].size, bottom.size);
  assert.deepEqual(tabGroups(right), [["objects", "choices"]]);
  const projected = projectWorkspaceModel(restored, visibility, false);
  assert.ok(projected);
  assert.equal(projected.root.type, "split");
  assert.deepEqual(tabGroups(projected.root), [["story"], ["objects", "choices"]]);
  assert.equal(projected.root.children[1].size, objects.size);
});

test("restoring a hidden bottom tab keeps the outer resize and the inner proportions", () => {
  const preset = readWorkspaceModel();
  assert.equal(preset.root.type, "split");
  const [center, right] = preset.root.children;
  assert.equal(center.type, "split");
  const [main, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const [actions, stats] = bottom.children;
  const previous = {
    ...preset,
    root: {
      ...preset.root,
      children: [
        {
          ...center,
          children: [
            main,
            {
              ...bottom,
              children: [
                { ...actions, size: 60 },
                { ...stats, size: 40 },
              ],
            },
          ],
        },
        right,
      ],
    },
  };
  const visibility = { ...allVisible, info: false };
  const projected = projectWorkspaceModel(previous, visibility, false);
  assert.ok(projected);
  assert.equal(projected.root.type, "split");
  const [projectedCenter, projectedRight] = projected.root.children;
  assert.equal(projectedCenter.type, "split");
  const [projectedMain, projectedActions] = projectedCenter.children;
  const resized = {
    ...projected,
    root: {
      ...projected.root,
      children: [
        {
          ...projectedCenter,
          children: [
            { ...projectedMain, size: 65 },
            { ...projectedActions, size: 35 },
          ],
        },
        projectedRight,
      ],
    },
  };

  const saved = keepHiddenWorkspacePanels(resized, previous, visibility);
  const restored = restoreWorkspaceModel(JSON.parse(JSON.stringify(saved)));
  assert.ok(restored);
  assert.equal(restored.root.type, "split");
  const [restoredCenter] = restored.root.children;
  assert.equal(restoredCenter.type, "split");
  const [, restoredBottom] = restoredCenter.children;
  assert.equal(restoredBottom.type, "split");
  assert.equal(restoredBottom.size, 35);
  assert.deepEqual(
    restoredBottom.children.map(({ size }) => size),
    [60, 40],
  );
  assert.deepEqual(projectWorkspaceModel(restored, visibility, false)?.root, resized.root);
});

test("hiding Main keeps the other docks available and permits an empty workspace", () => {
  const model = readWorkspaceModel();
  const projected = projectWorkspaceModel(model, { ...allVisible, story: false }, false);
  assert.ok(projected);
  assert.deepEqual(tabGroups(projected.root), [["choices"], ["info"], ["objects"]]);
  const empty = { story: false, info: false, objects: false, choices: false };
  assert.equal(projectWorkspaceModel(model, empty, false), null);
});

test("hidden panels are saved when none of the visible tabs remain in their original group", () => {
  const model = readWorkspaceModel();
  const visibility = { story: false, info: true, objects: true, choices: false };
  const projected = projectWorkspaceModel(model, visibility, false);
  assert.ok(projected);
  assert.equal(projected.root.type, "split");
  const next = {
    ...projected,
    root: {
      ...projected.root,
      children: projected.root.children
        .toReversed()
        .map((child) => ({ ...child, id: `${child.id}-moved` })),
    },
  };
  const merged = keepHiddenWorkspacePanels(next, model, visibility);
  const restored = restoreWorkspaceModel(merged);
  assert.ok(restored);
  assert.deepEqual(tabGroups(projectWorkspaceModel(restored, visibility, false)!.root), [
    ["objects"],
    ["info"],
  ]);
});

test("a saved model restores current pane names and requires all four panes", () => {
  const preset = createWorkspaceModel(controlsBelowPositions, sizes);
  const withInput = projectWorkspaceModel(preset, allVisible, true);
  const restored = restoreWorkspaceModel(withInput);
  assert.ok(restored);
  assert.match(JSON.stringify(restored), /"title":"Actions"/);
  assert.doesNotMatch(JSON.stringify(restored), /"title":"Input"/);

  const incomplete = projectWorkspaceModel(preset, { ...allVisible, info: false }, false);
  assert.equal(restoreWorkspaceModel(incomplete), null);
  assert.equal(restoreWorkspaceModel({ version: 1, root: { type: "split" } }), null);
});

test("resizing with Main hidden keeps Objects beside the whole center after reload", () => {
  const previous = readWorkspaceModel();
  const visible = { ...allVisible, story: false };
  const resized = projectWorkspaceModel(previous, visible, false)!;
  assert.equal(resized.root.type, "split");
  assert.deepEqual(tabGroups(resized.root), [["choices"], ["info"], ["objects"]]);
  const widths = [30, 45, 25];
  resized.root.children.forEach((node, i) => (node.size = widths[i]));

  const saved = keepHiddenWorkspacePanels(resized, previous, visible);
  const restored = restoreWorkspaceModel(JSON.parse(JSON.stringify(saved)))!;
  assert.equal(restored.root.type, "split");
  assert.equal(restored.root.orientation, "horizontal");
  const [center, objects] = restored.root.children;
  assert.equal(center.type, "split");
  assert.equal(center.size, 75);
  assert.deepEqual(tabGroups(objects), [["objects"]]);
  assert.equal(objects.size, 25);
  const [main, bottom] = center.children;
  assert.deepEqual(tabGroups(main), [["story"]]);
  assert.equal(bottom.type, "split");
  assert.equal(bottom.size, "192px");
  assert.deepEqual(
    bottom.children.map((node) => node.size),
    [40, 60],
  );
  assert.deepEqual(projectWorkspaceModel(restored, visible, false)?.root, resized.root);
});

test("repeated visible resizes preserve the hidden panel's percentage", () => {
  const { root } = readWorkspaceModel();
  assert.equal(root.type, "split");
  const [center, objects] = root.children;
  assert.equal(center.type, "split");
  const [main, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const panels = [main, ...bottom.children, objects];
  let previous: WorkspaceModelInput<WorkspacePane> = {
    version: 1,
    root: { ...root, children: panels.map((node, i) => ({ ...node, size: i ? 20 : 40 })) },
  };
  const visible = { ...allVisible, info: false };
  for (const widths of [
    [55, 30, 15],
    [50, 20, 30],
    [45, 30, 25],
  ]) {
    const resized = projectWorkspaceModel(previous, visible, false)!;
    assert.equal(resized.root.type, "split");
    resized.root.children.forEach((node, i) => (node.size = widths[i]));
    previous = restoreWorkspaceModel(keepHiddenWorkspacePanels(resized, previous, visible))!;
    assert.equal(previous.root.type, "split");
    assert.deepEqual(
      previous.root.children.map((node) => node.size),
      [widths[0] * 0.8, widths[1] * 0.8, 20, widths[2] * 0.8],
    );
  }
});

test("the bottom row retains its own split when both Main and Objects are hidden", () => {
  const previous = readWorkspaceModel();
  const visible = { ...allVisible, story: false, objects: false };
  const resized = projectWorkspaceModel(previous, visible, false)!;
  assert.equal(resized.root.type, "split");
  const widths = [35, 65];
  resized.root.children.forEach((node, i) => (node.size = widths[i]));
  const saved = keepHiddenWorkspacePanels(resized, previous, visible);
  const restored = restoreWorkspaceModel(JSON.parse(JSON.stringify(saved)))!;
  const row = projectWorkspaceModel(restored, visible, false)!;
  assert.equal(row.root.type, "split");
  assert.deepEqual(
    row.root.children.map((node) => node.size),
    widths,
  );
  assert.equal(restored.root.type, "split");
  assert.deepEqual(tabGroups(restored.root.children[0]), [["story"], ["choices"], ["info"]]);
  assert.deepEqual(tabGroups(restored.root.children[1]), [["objects"]]);
});

test("moving a tab beside Main keeps its visible share when old neighbors are hidden", () => {
  const previous = readWorkspaceModel();
  assert.equal(previous.root.type, "split");
  const [center, objects] = previous.root.children;
  assert.equal(center.type, "split");
  assert.equal(objects.type, "tabset");
  const [story, bottom] = center.children;
  assert.equal(bottom.type, "split");
  const [actions, stats] = bottom.children;
  assert.equal(actions.type, "tabset");
  assert.equal(stats.type, "tabset");
  const model = {
    ...previous,
    root: {
      ...previous.root,
      children: [
        { ...story, size: 60 },
        { ...actions, size: 40, tabs: [...actions.tabs, ...stats.tabs, ...objects.tabs] },
      ],
    },
  };
  const visible = { ...allVisible, info: false, objects: false };
  const moved = projectWorkspaceModel(model, visible, false)!;
  assert.equal(moved.root.type, "split");
  moved.root.children = [
    { ...actions, id: "moved", size: 50 },
    { ...story, size: 50 },
  ];
  const saved = keepHiddenWorkspacePanels(moved, model, visible);
  const shown = projectWorkspaceModel(saved, visible, false)!;
  assert.equal(shown.root.type, "split");
  assert.deepEqual(tabGroups(shown.root), [["choices"], ["story"]]);
  assert.deepEqual(
    shown.root.children.map((node) => node.size),
    [50, 50],
  );
  assert.deepEqual(tabGroups(saved.root), [["choices"], ["story"], ["info", "objects"]]);
});

test("old panel widths are migrated, and a saved workspace takes precedence", (t) => {
  const preferences = new Map([
    ["qspira-panel-widths", JSON.stringify({ controls: 314 })],
    ["qspira-workspace-layout", "invalid JSON"],
  ]);
  const localStorage = {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => preferences.set(key, value),
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
  });
  const migrated = readWorkspaceModel();
  assert.equal(migrated.root.type, "split");
  assert.equal(migrated.root.children[1].size, "314px");
  const custom = createWorkspaceModel(controlsBelowPositions, sizes);
  saveWorkspaceModel(custom);
  assert.deepEqual(readWorkspaceModel(), restoreWorkspaceModel(custom));
});

test("flattened splits keep fixed widths without turning a row height into a width", () => {
  const preset = readWorkspaceModel();
  assert.equal(preset.root.type, "split");
  const [center, objects] = preset.root.children;
  assert.equal(center.type, "split");
  const bottom = center.children[1];
  assert.equal(bottom.type, "split");
  bottom.children[1].size = "240px";
  const visible = { ...allVisible, story: false };
  const row = projectWorkspaceModel(preset, visible, false)!;
  assert.equal(row.root.type, "split");
  assert.deepEqual(
    row.root.children.map((node) => node.size),
    [undefined, "240px", objects.size],
  );
  const saved = keepHiddenWorkspacePanels(row, preset, visible);
  assert.equal(saved.root.type, "split");
  assert.equal(saved.root.children[0].size, undefined);
  assert.deepEqual(projectWorkspaceModel(saved, visible, false)?.root, row.root);

  const single = projectWorkspaceModel(saved, { ...visible, choices: false }, false)!;
  assert.equal(single.root.type, "split");
  assert.equal(single.root.children[0].size, undefined);
});
