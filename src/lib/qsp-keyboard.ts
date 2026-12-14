import { isDirectionKey } from "./qsp-panel-navigation";

function editing(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest("input:not([type=file]), textarea, select, [contenteditable], [role=textbox]"),
    )
  );
}

export function shortcutBlocked(target: EventTarget | null = null) {
  if (editing(target) || editing(document.activeElement)) return true;
  return Array.from(
    document.querySelectorAll(
      '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"], [role="menu"]',
    ),
  ).some(
    (element) =>
      element.getClientRects().length > 0 &&
      window.getComputedStyle(element).visibility !== "hidden",
  );
}

// Fall back to physical keys for players using a non-Latin keyboard layout.
function letterKey(event: KeyboardEvent) {
  return /^[a-z]$/i.test(event.key)
    ? event.key.toUpperCase()
    : /^Key([A-Z])$/.exec(event.code)?.[1];
}

// Resolve the command before dispatch so toolbar and game keys never compete.
export function shortcutCommand(event: KeyboardEvent, selecting: boolean) {
  const { key, code, ctrlKey, metaKey, shiftKey } = event;
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    (ctrlKey && metaKey) ||
    shortcutBlocked(event.target)
  )
    return { kind: "cancel" } as const;

  const letter = letterKey(event);
  const direction = isDirectionKey(letter);
  const modified = ctrlKey || metaKey;
  const shiftedNavigation = shiftKey && (direction || letter === "F" || letter === "G");
  if (selecting && !modified && !shiftedNavigation) return { kind: "hint", letter } as const;

  if (!modified) {
    if (direction) return { kind: shiftKey ? "focus" : "scroll", direction: letter } as const;
    if (letter === "F") return { kind: "hints", all: shiftKey } as const;
    if (letter === "G") return { kind: "edge", bottom: shiftKey } as const;
    if (!shiftKey && (letter === "D" || letter === "U"))
      return { kind: "page", down: letter === "D" } as const;
  }

  if (letter && !shiftKey) {
    const modifier = metaKey ? "Meta+" : ctrlKey ? "Control+" : "";
    const control = document.querySelector<HTMLElement>(
      `[data-qsp-toolbar] [aria-keyshortcuts~="${modifier}${letter}"]`,
    );
    if (control && !control.matches(":disabled, [aria-disabled=true]"))
      return { kind: "toolbar", control } as const;
  }
  if (modified || key === "Escape") return { kind: "cancel" } as const;
  // The number row is layout-independent. The keypad can also send navigation keys.
  const digit = /^Digit([0-9])$/.exec(code)?.[1] ?? (/^[0-9]$/.test(key) ? key : undefined);
  if (digit !== undefined) return { kind: "action", digit } as const;
}
