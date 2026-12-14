import { normalizeWorkspaceModel, type WorkspaceNodeInput } from "react-resizable-panels";

import {
  workspacePanels,
  type WorkspaceLayout,
  type WorkspacePane,
} from "./qsp-workspace-model.ts";

type Node = WorkspaceNodeInput<WorkspacePane>;
type Visibility = Record<WorkspacePane, boolean>;
type Split = Extract<Node, { type: "split" }>;
type Tabset = Extract<Node, { type: "tabset" }>;

function visibleChildren(node: Split, visible?: Visibility) {
  if (!visible) return node.children;
  return node.children.filter((child) => panesIn(child).some((id) => visible[id]));
}

function visitSizes(node: Node, visit: (child: Node, key: string) => void, visible?: Visibility) {
  if (node.type !== "split") return;
  const siblings = visibleChildren(node, visible);
  for (const child of siblings) {
    if (child.id && siblings.length > 1) visit(child, node.orientation + ":" + child.id);
    visitSizes(child, visit, visible);
  }
}

// Workspace flattens adjacent splits and rescales percentages. It cannot
// rescale pixels, so retain fixed sizes only for nodes still on the same axis.
function normalize(model: WorkspaceLayout, visible?: Visibility, inputOnly = false) {
  const result = normalizeWorkspaceModel<WorkspacePane>(model, {
    mapTab(tab) {
      if (visible && !visible[tab.data]) return null;
      return tab.data === "choices"
        ? { ...tab, title: inputOnly ? workspacePanels.input : workspacePanels.choices }
        : tab;
    },
  });
  if (!result || result.root.type !== "split") return result;

  const fixed = new Map<string, string>();
  visitSizes(
    model.root,
    (child, key) => {
      if (typeof child.size === "string") fixed.set(key, child.size);
    },
    visible,
  );
  if (fixed.size)
    visitSizes(result.root, (child, key) => {
      const size = fixed.get(key);
      if (size !== undefined) child.size ??= size;
    });
  return result;
}

export function projectWorkspaceModel(
  model: WorkspaceLayout,
  visible: Visibility,
  inputOnly: boolean,
) {
  if (!Object.values(visible).some(Boolean)) return null;
  // When only one branch survives, start there. Flattening it into an empty
  // parent first would discard its internal sizes if the parent used pixels.
  let root = model.root;
  while (root.type === "split") {
    const shown = visibleChildren(root, visible);
    if (shown.length !== 1) break;
    root = { ...shown[0], size: root.size };
  }
  return normalize({ ...model, root }, visible, inputOnly);
}

function groups(node: Node): Tabset[] {
  return node.type === "tabset" ? [node] : node.children.flatMap(groups);
}

function panesIn(node: Node) {
  return groups(node).flatMap((group) => group.tabs.map((tab) => tab.data));
}

function totalPercentage(nodes: Node[]) {
  let total = 0;
  for (const node of nodes) {
    if (typeof node.size !== "number") return;
    total += node.size;
  }
  return total;
}

// Workspace can flatten adjacent splits when a pane disappears. Only wrap the
// affected siblings, e.g. Actions and Stats without the Objects column.
function updateAround(
  node: Node,
  panes: WorkspacePane[],
  update: (node: Node, offset: number) => Node,
  orientation?: Split["orientation"],
): Node {
  if (node.type === "tabset") return update(node, 0);
  const children = [...node.children];
  const matches = children.map((child) => panesIn(child).some((id) => panes.includes(id)));
  const start = matches.indexOf(true);
  const end = matches.lastIndexOf(true);
  if (start === -1) return node;
  if (node.orientation === orientation && (start !== end || children[start].type === "tabset"))
    return update(node, start);
  if (start === end) {
    children[start] = updateAround(children[start], panes, update, orientation);
  } else if (start === 0 && end === children.length - 1) {
    return update(node, 0);
  } else {
    const range = children.slice(start, end + 1);
    const group = { ...node, id: undefined, children: range, size: totalPercentage(range) };
    children.splice(start, range.length, update(group, 0));
  }
  return { ...node, children };
}

function hiddenBranch(root: Node, visible: Visibility) {
  if (panesIn(root).every((id) => visible[id])) return;
  return normalizeWorkspaceModel<WorkspacePane>(
    { version: 1, root },
    { mapTab: (tab) => (visible[tab.data] ? null : tab) },
  )?.root;
}

function restoreSplit(
  saved: Split,
  branches: WorkspacePane[][],
  missing: { index: number; hidden: Node }[],
) {
  const first = branches.findIndex((branch) => branch.length);
  const original = saved.children[first];
  // A whole nested group can surface with the same orientation as its ancestor.
  const nested =
    original.type === "split" &&
    branches[first].length > 1 &&
    branches.filter((branch) => branch.length).length === 1;
  const reserved = totalPercentage(missing.map((item) => item.hidden));

  return (node: Node, offset: number): Node => {
    if (node.type === "split" && node.orientation === saved.orientation && !nested) {
      // Visible percentages fill 100%. Reserve the hidden siblings' original share.
      const children = node.children.map((child) =>
        reserved !== undefined && typeof child.size === "number"
          ? { ...child, size: (child.size * (100 - reserved)) / 100 }
          : child,
      );
      for (const item of missing) children.splice(offset + item.index, 0, item.hidden);
      return { ...node, children };
    }

    // The only surviving branch now carries its parent's size. Wrap it again
    // before restoring nested splits, so the outer and inner sizes stay distinct.
    return {
      ...saved,
      id: undefined,
      size: node.id === undefined ? (node.size ?? saved.size) : node.size,
      children: [
        ...missing.filter((item) => item.index < first).map((item) => item.hidden),
        { ...node, size: original.size },
        ...missing.filter((item) => item.index > first).map((item) => item.hidden),
      ],
    };
  };
}

/** Reinsert only the parts omitted from Workspace's model. Moved tabs must
 * leave their hidden neighbors in the original dock. */
export function keepHiddenWorkspacePanels(
  next: WorkspaceLayout,
  previous: WorkspaceLayout,
  visible: Visibility,
): WorkspaceLayout {
  if (Object.values(visible).every(Boolean)) return next;
  const current = new Map(
    groups(next.root).flatMap((group) => group.tabs.map((tab) => [tab.data, group.id] as const)),
  );
  const unchanged = new Set(
    groups(previous.root)
      .map(
        (group) =>
          group.tabs.find((tab) => visible[tab.data] && current.get(tab.data) === group.id)?.data,
      )
      .filter((id) => id !== undefined),
  );

  // Fall back to visible tabs if every tab changed groups while Main was hidden.
  function anchors(node: Node): WorkspacePane[] {
    return panesIn(node).filter((id) => (unchanged.size ? unchanged.has(id) : visible[id]));
  }
  let root = next.root;
  function visit(saved: Node) {
    const panes = anchors(saved);
    if (!panes.length) return;
    if (saved.type === "tabset") {
      const hidden = saved.tabs.filter((tab) => !visible[tab.data]);
      if (!hidden.length) return;
      root = updateAround(root, [panes[0]], (node) => {
        if (node.type !== "tabset") return node;
        const tabs = [...node.tabs];
        for (const tab of hidden) tabs.splice(saved.tabs.indexOf(tab), 0, tab);
        return { ...node, tabs };
      });
      return;
    }

    const branches = saved.children.map(anchors);
    const missing = saved.children.flatMap((child, index) => {
      const hidden = branches[index].length ? undefined : hiddenBranch(child, visible);
      return hidden ? [{ index, hidden }] : [];
    });
    if (missing.length)
      root = updateAround(root, panes, restoreSplit(saved, branches, missing), saved.orientation);
    saved.children.forEach(visit);
  }

  visit(previous.root);
  return normalize({ ...next, root }) ?? previous;
}
