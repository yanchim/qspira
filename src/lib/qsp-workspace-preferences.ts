import {
  createWorkspaceModel,
  panelIds,
  regions,
  restoreWorkspaceModel,
  workspaceWindowIds,
  type PanelPositions,
  type RegionSizes,
  type WorkspaceLayout,
  type WorkspacePanelId,
  type WorkspaceWindowId,
} from "./qsp-workspace-model.ts";

const layoutKey = "qspira-workspace-layout";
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

function savePreference(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The current layout remains usable when storage is unavailable.
  }
}

export function saveHiddenWorkspaceWindows(hidden: WorkspaceWindowId[]) {
  savePreference(hiddenWindowsKey, hidden);
}

export function saveWorkspaceModel(model: WorkspaceLayout) {
  savePreference(layoutKey, model);
}

export function readWorkspaceModel(): WorkspaceLayout {
  return (
    restoreWorkspaceModel(readPreference(layoutKey)) ??
    createWorkspaceModel(readPanelPositions(), readRegionSizes())
  );
}

// First run and migration from the old region and width preferences.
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

function readPanelPositions(): PanelPositions {
  const saved = readPreference("qspira-panel-positions");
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

function readRegionSizes(): RegionSizes {
  const saved = readPreference("qspira-panel-sizes");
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
