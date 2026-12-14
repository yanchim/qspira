import {
  normalizeWorkspaceModel,
  type TabNode,
  type WorkspaceModelInput,
  type WorkspaceNodeInput,
} from "react-resizable-panels";

export const workspacePanels = {
  story: "Main",
  info: "Stats",
  objects: "Objects",
  choices: "Actions",
  input: "Input",
} as const;

export type WorkspaceWindowId = keyof typeof workspacePanels;
export const workspaceWindowIds = Object.keys(workspacePanels) as WorkspaceWindowId[];

export const panelIds = ["info", "objects", "choices"] as const;
export type WorkspacePanelId = (typeof panelIds)[number];
export const regions = ["left", "right", "top", "bottom"] as const;
type WorkspaceRegion = (typeof regions)[number];
export type PanelPositions = Record<WorkspaceRegion, WorkspacePanelId[]>;
export type RegionSizes = Record<WorkspaceRegion, number>;

export type WorkspacePane = WorkspacePanelId | "story";
export type WorkspaceLayout = WorkspaceModelInput<WorkspacePane>;
type Node = WorkspaceNodeInput<WorkspacePane>;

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

export function createWorkspaceModel(
  positions: PanelPositions,
  sizes: RegionSizes,
): WorkspaceLayout {
  function dock(region: WorkspaceRegion) {
    const panels = positions[region].map(panel);
    if (!panels.length) return undefined;
    return {
      ...split(region, region === "top" || region === "bottom" ? "horizontal" : "vertical", panels),
      size: `${sizes[region]}px`,
    };
  }

  const center = split("center", "vertical", [dock("top"), panel("story"), dock("bottom")]);
  return {
    version: 1,
    root: split("workspace", "horizontal", [dock("left"), center, dock("right")]),
  };
}

export function restoreWorkspaceModel(value: unknown): WorkspaceLayout | null {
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
