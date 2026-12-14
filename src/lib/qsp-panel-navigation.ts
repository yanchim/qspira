export const directions = {
  H: [-1, 0],
  J: [0, 1],
  K: [0, -1],
  L: [1, 0],
} as const;

export type DirectionKey = keyof typeof directions;

export function isDirectionKey(key: string | undefined): key is DirectionKey {
  return !!key && Object.hasOwn(directions, key);
}

export function panelId(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const panel = target.closest<HTMLElement>("[data-workspace-panel], [data-panel-move]");
  return panel?.dataset.workspacePanel ?? panel?.dataset.panelMove;
}

function visiblePanels() {
  const panels = [];
  for (const root of document.querySelectorAll<HTMLElement>("[data-workspace-panel]")) {
    const viewport = root.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]");
    if (!viewport?.checkVisibility({ visibilityProperty: true })) continue;
    const rect = viewport.getBoundingClientRect();
    if (rect.width && rect.height) panels.push({ root, viewport, rect });
  }
  return panels;
}

type Panel = ReturnType<typeof visiblePanels>[number];

// In a stacked layout the workspace can own the scroll range instead of the pane.
function verticalScroller({ root, viewport }: Panel) {
  if (viewport.scrollHeight > viewport.clientHeight) return viewport;
  const workspace = root.closest<HTMLElement>("[data-slot=scroll-area-viewport]");
  return workspace && workspace.scrollHeight > workspace.clientHeight ? workspace : viewport;
}

export function panelNavigation(id: string | undefined) {
  const panels = visiblePanels();
  const find = (name: string) => panels.find(({ root }) => root.dataset.workspacePanel === name);
  const current = (id && find(id)) || find("story") || panels[0];
  if (!current) return;
  return {
    root: current.root,
    get verticalArea() {
      return verticalScroller(current);
    },
    focus(key: DirectionKey) {
      const next = neighbor(panels, current.rect, key);
      if (!next) return;
      const { viewport } = next;
      viewport.focus({ preventScroll: true });
      if (document.activeElement !== viewport) return;
      viewport.dataset.transientFocus = "";
      viewport.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    scrollArea(key: DirectionKey) {
      return directions[key][0] ? horizontalScroller(current) : verticalScroller(current);
    },
  };
}

// Use shared edges, not DOM order. Docked panes can be moved, resized or stacked.
function neighbor(panels: Panel[], from: DOMRect, key: DirectionKey) {
  const [dx] = directions[key];
  let best: Panel | undefined;
  let distance = Infinity;
  for (const panel of panels) {
    const to = panel.rect;
    const gap = {
      H: from.left - to.right,
      J: to.top - from.bottom,
      K: from.top - to.bottom,
      L: to.left - from.right,
    }[key];
    const overlap = dx
      ? Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top)
      : Math.min(from.right, to.right) - Math.max(from.left, to.left);
    if (panel.rect === from || gap < -1 || overlap <= 0) continue;
    if (gap < distance) {
      best = panel;
      distance = gap;
    }
  }
  return best;
}

function horizontalScroller({ viewport, rect }: Panel) {
  if (viewport.scrollWidth > viewport.clientWidth) return viewport;
  // Wide tables and preformatted text can scroll independently of the pane.
  const areas = Array.from(
    viewport.querySelectorAll<HTMLElement>("[data-qsp-scroll-x], pre"),
  ).filter((area) => {
    if (area.scrollWidth <= area.clientWidth) return false;
    const box = area.getBoundingClientRect();
    return box.bottom > rect.top && box.top < rect.bottom;
  });
  return areas.find((area) => area.contains(document.activeElement)) ?? areas[0];
}
