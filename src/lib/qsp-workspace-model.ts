import {
  normalizeWorkspaceModel,
  type TabNode,
  type WorkspaceModelInput,
  type WorkspaceNodeInput,
} from "react-resizable-panels";

import {
  isWorkspaceRow,
  panelIds,
  readPanelPositions,
  readRegionSizes,
  workspacePanels,
  type PanelPositions,
  type RegionSizes,
  type WorkspacePanelId,
  type WorkspaceRegion,
} from "./qsp-workspace-preferences.ts";

export type WorkspacePane = WorkspacePanelId | "story";
export type WorkspaceVisibility = Record<WorkspacePane, boolean>;
type Model = WorkspaceModelInput<WorkspacePane>;
type Node = WorkspaceNodeInput<WorkspacePane>;

const storageKey = "qspira-workspace-layout";
const paneIds = ["story", ...panelIds] as const;

function workspaceTab(id: WorkspacePane): TabNode<WorkspacePane> {
  return {
    id: `${id}-tab`,
    data: id,
    title: workspacePanels[id],
    disableDrag: id === "story",
    disableClose: true,
  };
}

function split(
  id: string,
  orientation: "horizontal" | "vertical",
  nodes: (Node | undefined)[],
): Node {
  const children = nodes.filter((node) => node !== undefined);
  return children.length === 1 ? children[0] : { type: "split", id, orientation, children };
}

function panel(id: WorkspacePane): Node {
  return {
    type: "tabset",
    id,
    ...(id === "story" && { minWidth: "320px", minHeight: "110px" }),
    tabs: [workspaceTab(id)],
  };
}

export function createWorkspaceModel(positions: PanelPositions, sizes: RegionSizes): Model {
  function dock(region: WorkspaceRegion) {
    const panels = positions[region].map(panel);
    if (!panels.length) return undefined;
    return {
      ...split(region, isWorkspaceRow(region) ? "horizontal" : "vertical", panels),
      size: `${sizes[region]}px`,
    };
  }

  const center = split("center", "vertical", [dock("top"), panel("story"), dock("bottom")]);
  return {
    version: 1,
    root: split("workspace", "horizontal", [dock("left"), center, dock("right")]),
  };
}

export function restoreWorkspaceModel(value: unknown): Model | null {
  const seen = new Set<WorkspacePane>();
  const model = normalizeWorkspaceModel<WorkspacePane>(value, {
    mapTab: (tab) => {
      const id = paneIds.find((pane) => tab.data === pane && tab.id === `${pane}-tab`);
      if (!id || seen.has(id)) return null;
      seen.add(id);
      return workspaceTab(id);
    },
  });
  return model && seen.size === paneIds.length && !model.floating?.length ? model : null;
}

export function readWorkspaceModel(): Model {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const model = stored && restoreWorkspaceModel(JSON.parse(stored));
    if (model) return model;
  } catch {
    // Layout settings may be invalid or storage may be unavailable.
  }
  return createWorkspaceModel(readPanelPositions(), readRegionSizes());
}

export function saveWorkspaceModel(model: Model) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(model));
  } catch {
    // The current layout remains usable when storage is unavailable.
  }
}

function isVisible(tab: TabNode<WorkspacePane>, visible: WorkspaceVisibility) {
  return visible[tab.data];
}

export function projectWorkspaceModel(
  model: Model,
  visible: WorkspaceVisibility,
  inputOnly: boolean,
): Model | null {
  if (!Object.values(visible).some(Boolean)) return null;
  return normalizeWorkspaceModel<WorkspacePane>(model, {
    mapTab: (tab) => {
      if (!isVisible(tab, visible)) return null;
      return tab.data === "choices"
        ? { ...tab, title: inputOnly ? workspacePanels.input : workspacePanels.choices }
        : tab;
    },
  });
}

function tabsIn(node: Node): TabNode<WorkspacePane>[] {
  return node.type === "tabset" ? node.tabs : node.children.flatMap(tabsIn);
}

function hiddenBranch(node: Node, visible: WorkspaceVisibility): Node | undefined {
  if (node.type === "tabset") {
    const tabs = node.tabs.filter((tab) => !isVisible(tab, visible));
    return tabs.length ? { ...node, tabs } : undefined;
  }

  const children = node.children
    .map((child) => hiddenBranch(child, visible))
    .filter((child) => child !== undefined);
  return children.length ? { ...node, children } : undefined;
}

function updateAround(
  root: Node,
  tabs: TabNode<WorkspacePane>[],
  update: (node: Node) => Node,
): Node {
  // Keep a hidden branch beside the narrowest surviving group that contained its visible neighbors.
  if (root.type === "split") {
    const index = root.children.findIndex((child) => {
      const contained = tabsIn(child);
      return tabs.every((tab) => contained.some(({ id }) => id === tab.id));
    });
    if (index !== -1) {
      const children = [...root.children];
      children[index] = updateAround(children[index], tabs, update);
      return { ...root, children };
    }
  }
  return update(root);
}

export function keepHiddenWorkspacePanels(
  next: Model,
  previous: Model,
  visible: WorkspaceVisibility,
): Model {
  if (Object.values(visible).every(Boolean)) return next;

  const currentGroups = new Map<string, string | undefined>();
  function indexGroups(node: Node) {
    if (node.type === "split") {
      node.children.forEach(indexGroups);
    } else {
      node.tabs.forEach((tab) => currentGroups.set(tab.id, node.id));
    }
  }
  indexGroups(next.root);

  function anchors(node: Node, matchGroup: boolean): TabNode<WorkspacePane>[] {
    if (node.type === "split") return node.children.flatMap((child) => anchors(child, matchGroup));
    // A moved tab must not pull along other panels from its former dock.
    return node.tabs.filter(
      (tab) => currentGroups.has(tab.id) && (!matchGroup || currentGroups.get(tab.id) === node.id),
    );
  }
  // With Main hidden, every remaining tab can leave its previous group.
  const matchGroup = anchors(previous.root, true).length > 0;

  function restore(current: Node, saved: Node): Node {
    const visibleTabs = anchors(saved, matchGroup);
    if (saved.type === "tabset") {
      const hiddenTabs = saved.tabs.filter((tab) => !isVisible(tab, visible));
      if (!hiddenTabs.length || !visibleTabs.length) return current;

      return updateAround(current, [visibleTabs[0]], (node) => {
        if (node.type !== "tabset") return node;
        const tabs = [...node.tabs];
        for (const tab of hiddenTabs) {
          tabs.splice(saved.tabs.indexOf(tab), 0, tab);
        }
        return { ...node, tabs };
      });
    }

    const branches = saved.children.map((child) => ({
      child,
      anchors: anchors(child, matchGroup),
    }));
    const shown = branches.filter((branch) => branch.anchors.length);
    if (!shown.length) return current;

    const updated = shown.reduce((node, branch) => restore(node, branch.child), current);
    const missing = branches.flatMap(({ anchors, child }, index) => {
      const hidden = anchors.length ? undefined : hiddenBranch(child, visible);
      return hidden ? [{ index, hidden }] : [];
    });
    if (!missing.length) return updated;

    return updateAround(updated, visibleTabs, (node) => {
      if (node.type === "split" && node.id === saved.id && node.orientation === saved.orientation) {
        const children = [...node.children];
        for (const { index, hidden } of missing) children.splice(index, 0, hidden);
        return { ...node, children };
      }

      // The projected branch carried the split's size in its parent. Keep that
      // size on the restored split and recover the original size inside it.
      const first = branches.indexOf(shown[0]);
      return {
        ...saved,
        id: undefined,
        size: node.size,
        children: [
          ...missing.filter(({ index }) => index < first).map(({ hidden }) => hidden),
          { ...node, size: shown.length === 1 ? shown[0].child.size : undefined },
          ...missing.filter(({ index }) => index > first).map(({ hidden }) => hidden),
        ],
      };
    });
  }

  return { ...next, root: restore(next.root, previous.root) };
}
