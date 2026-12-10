export const workspacePanels = {
  story: "Main",
  info: "Stats",
  objects: "Objects",
  choices: "Actions",
  input: "Input",
} as const;

export type WorkspaceWindowId = keyof typeof workspacePanels;
export const workspaceWindowIds = Object.keys(workspacePanels) as WorkspaceWindowId[];

export const workspaceRegions = {
  left: "Left",
  right: "Right",
  top: "Top",
  bottom: "Bottom",
} as const;

export const panelIds = ["info", "objects", "choices"] as const;
export type WorkspacePanelId = (typeof panelIds)[number];
export type WorkspaceRegion = keyof typeof workspaceRegions;
export type PanelPositions = Record<WorkspaceRegion, WorkspacePanelId[]>;
export type RegionSizes = Record<WorkspaceRegion, number>;

export const regions = Object.keys(workspaceRegions) as WorkspaceRegion[];

export function isWorkspaceRow(region: WorkspaceRegion) {
  return region === "top" || region === "bottom";
}

const initialPositions: PanelPositions = {
  left: [],
  right: ["objects"],
  top: [],
  bottom: ["choices", "info"],
};

const defaultRegionSizes: RegionSizes = {
  left: 256,
  right: 288,
  top: 168,
  bottom: 192,
};

const positionKey = "qspira-panel-positions";
const sizeKey = "qspira-panel-sizes";
const hiddenWindowsKey = "qspira-hidden-windows";

function readPreference(key: string) {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function readHiddenWorkspaceWindows(): WorkspaceWindowId[] {
  const saved = readPreference(hiddenWindowsKey);
  if (Array.isArray(saved)) return workspaceWindowIds.filter((id) => saved.includes(id));
  return readPreference("qspira-show-objects") === false ? ["objects"] : [];
}

export function saveHiddenWorkspaceWindows(hidden: WorkspaceWindowId[]) {
  try {
    window.localStorage.setItem(hiddenWindowsKey, JSON.stringify(hidden));
  } catch {
    // Keep the current session usable when storage is unavailable.
  }
}

export function readPanelPositions(): PanelPositions {
  const saved = readPreference(positionKey);
  const positions: PanelPositions = { left: [], right: [], top: [], bottom: [] };
  const seen = new Set<WorkspacePanelId>();
  for (const region of regions) {
    if (!Array.isArray(saved?.[region])) continue;
    for (const id of saved[region]) {
      if (!panelIds.includes(id) || seen.has(id)) continue;
      positions[region].push(id);
      seen.add(id);
    }
  }
  for (const region of regions) {
    positions[region].push(...initialPositions[region].filter((id) => !seen.has(id)));
  }
  return positions;
}

export function readRegionSizes(): RegionSizes {
  const saved = readPreference(sizeKey);
  const legacy = readPreference("qspira-panel-widths");
  const pixels = (size: unknown, fallback: number) =>
    typeof size === "number" && Number.isFinite(size) && size > 0 ? size : fallback;
  return {
    left: pixels(saved?.left ?? legacy?.info ?? legacy?.character, defaultRegionSizes.left),
    right: pixels(saved?.right ?? legacy?.controls, defaultRegionSizes.right),
    top: pixels(saved?.top, defaultRegionSizes.top),
    bottom: pixels(saved?.bottom, defaultRegionSizes.bottom),
  };
}
