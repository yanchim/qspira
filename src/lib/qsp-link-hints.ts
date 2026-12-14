const letters = "ASDFJKLGHWERUIO";

// Expand the shortest prefixes first. No complete label can start another label.
export function hintLabels(count: number) {
  const labels = [...letters];
  let first = 0;
  while (labels.length - first < count) {
    const prefix = labels[first++];
    for (const letter of letters) labels.push(prefix + letter);
  }
  return labels.slice(first, first + count);
}

type HintTarget = {
  target: HTMLElement;
  rect: DOMRect;
  panel: DOMRect;
};

export type LinkHint = ReturnType<typeof collectLinkHints>[number];

const panelSelector = "[data-qsp-hints]";
const selector = "button, a[href], [role=switch]";

function visibleRect(target: HTMLElement, panel: DOMRect) {
  if (
    target.matches(":disabled, [aria-disabled=true], [aria-current=page]") ||
    target.closest("[inert]") ||
    !target.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  )
    return;

  // Check the visible part of a wrapped or partially scrolled link for occlusion.
  for (const rect of target.getClientRects()) {
    const left = Math.max(rect.left, panel.left, 0);
    const top = Math.max(rect.top, panel.top, 0);
    const width = Math.min(rect.right, panel.right, window.innerWidth) - left;
    const height = Math.min(rect.bottom, panel.bottom, window.innerHeight) - top;
    // Avoid labelling unreadable slivers at the edges without dropping small icons.
    if (width < Math.min(12, rect.width) || height < Math.min(12, rect.height) || !width || !height)
      continue;
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    if (hit && target.contains(hit)) return new window.DOMRect(left, top, width, height);
  }
}

function besideTarget({ rect, panel, target }: HintTarget, width: number) {
  const indent = rect.left - panel.left;
  if (indent >= width + 2) {
    if (indent <= 36 || target.parentElement?.childNodes.length === 1) return rect.left - width - 2;
    return;
  }

  // A full-width button can have room inside it, after its label.
  if (target.childNodes.length === 1 && target.firstElementChild) {
    const content = target.firstElementChild.getBoundingClientRect();
    if (content.width && content.right > rect.left && content.right + width + 8 <= rect.right)
      return content.right + 6;
  }

  const next = target.nextSibling;
  const endsLine = !next || next.nodeName === "BR" || /^\s*\n/.test(next.nodeValue ?? "");
  if (endsLine && rect.right + width + 8 <= panel.right) {
    const edge = target.parentElement?.getBoundingClientRect().right ?? panel.right;
    if (rect.right + width + 8 <= edge) return rect.right + 6;
  }
}

// Keep dense rows of short links readable without shifting the game's layout.
function positionHints(targets: HintTarget[]) {
  const labels = hintLabels(targets.length);
  const placed: DOMRect[] = [];
  const height = 20;
  const step = height + 2;
  return targets.map((item, index) => {
    const { rect, panel, target } = item;
    const label = labels[index];
    const width = (label.length + 1) * 10;
    const beside = besideTarget(item, width);
    const x = beside ?? rect.left + Math.min(6, rect.width / 2) - width / 2;
    const left = Math.max(
      2,
      panel.left + 2,
      Math.min(x, Math.min(panel.right, window.innerWidth) - width - 2),
    );
    const minY = Math.max(2, panel.top + 2);
    const maxY = Math.min(window.innerHeight, panel.bottom) - height - 2;
    const preferred =
      rect.top + (beside === undefined ? -14 : Math.min(16, rect.height / 2) - height / 2);
    const start = Math.max(minY, Math.min(preferred, maxY));
    const top =
      [start, start - step, start + step, start - step * 2, start + step * 2].find(
        (y) =>
          y >= minY &&
          y <= maxY &&
          !placed.some(
            (box) =>
              left < box.right + 2 && left + width + 2 > box.left && Math.abs(y - box.top) < step,
          ),
      ) ?? start;
    placed.push(new window.DOMRect(left, top, width, height));
    return { target, rect, label, style: { left, top, width, height } };
  });
}

export function collectLinkHints(scope: ParentNode = document) {
  const targets: HintTarget[] = [];
  for (const root of scope.querySelectorAll(panelSelector)) {
    const panel = root.getBoundingClientRect();
    for (const target of root.querySelectorAll<HTMLElement>(selector)) {
      const rect = visibleRect(target, panel);
      if (rect) targets.push({ target, rect, panel });
    }
  }
  return positionHints(targets);
}

export function activateHint(hint: LinkHint) {
  const { target, rect } = hint;
  const panel = target.closest(panelSelector);
  if (!panel || !target.isConnected || !target.matches(selector)) return;
  const current = visibleRect(target, panel.getBoundingClientRect());
  if (current && current.left === rect.left && current.top === rect.top) target.click();
}
