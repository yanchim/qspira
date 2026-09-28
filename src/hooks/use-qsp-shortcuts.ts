import { useCallback, useLayoutEffect, useRef } from "react";

function editing(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest("input, textarea, select, [contenteditable], [role='textbox']"))
  );
}
function overlayOpen(): boolean {
  return Array.from(
    document.querySelectorAll(
      '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"], [role="menu"]',
    ),
  ).some(
    (element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden",
  );
}

/** Numeric choices share one cancellable input buffer, scoped to the current scene. */
export function useQspShortcuts(
  actions: readonly unknown[],
  enabled: boolean,
  onChoose: (index: number) => void,
) {
  const pending = useRef<{ digits: string; timer: number | null }>({ digits: "", timer: null });
  const clear = useCallback(() => {
    if (pending.current.timer !== null) window.clearTimeout(pending.current.timer);
    pending.current = { digits: "", timer: null };
  }, []);
  const choose = useCallback(
    (index: number) => {
      clear();
      onChoose(index);
    },
    [clear, onChoose],
  );

  useLayoutEffect(() => {
    if (!enabled) return;
    const actionCount = actions.length;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clear();
        return;
      }
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (editing(event.target) || overlayOpen()) {
        clear();
        return;
      }
      // The number row is layout-independent. The keypad can also send navigation keys.
      const digit =
        /^Digit([0-9])$/.exec(event.code)?.[1] ?? (/^[0-9]$/.test(event.key) ? event.key : null);
      if (digit === null) return;
      const digits = pending.current.digits + digit;
      const number = digits === "0" ? 10 : Number(digits);
      if (number < 1 || number > actionCount) {
        clear();
        return;
      }
      event.preventDefault();
      clear();
      if (digits !== "0" && number * 10 <= actionCount) {
        pending.current.digits = digits;
        pending.current.timer = window.setTimeout(() => {
          if (editing(document.activeElement) || overlayOpen()) clear();
          else choose(number - 1);
        }, 650);
      } else choose(number - 1);
    };
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("blur", clear);
    window.addEventListener("pointerdown", clear, true);
    return () => {
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pointerdown", clear, true);
      clear();
    };
  }, [actions, enabled, choose, clear]);
  return choose;
}
