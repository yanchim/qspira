import { useLayoutEffect, useRef, useState } from "react";

import { shortcutCommand, shortcutBlocked } from "@/lib/qsp-keyboard";
import { activateHint, collectLinkHints, type LinkHint } from "@/lib/qsp-link-hints";
import { panelId, panelNavigation } from "@/lib/qsp-panel-navigation";
import { createPanelScroller } from "@/lib/qsp-panel-scroller";

type HintSession = { hints: LinkHint[]; prefix: string };
const sequenceDelay = 650;

export function useQspShortcuts(
  actions: readonly unknown[] | undefined,
  enabled: boolean,
  onChoose: (index: number) => void,
  scene?: { main: string; stats: string; objects: readonly unknown[] },
) {
  const [session, setSession] = useState<HintSession | null>(null);
  const lastPanel = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const actionCount = actions?.length ?? 0;
    const scroller = createPanelScroller();
    let firstG: number | undefined;
    let digits = "";
    let timer: number | undefined;
    let active: HintSession | null = null;

    function show(next: HintSession | null) {
      active = next;
      setSession(next);
    }
    function clear() {
      if (digits) {
        window.clearTimeout(timer);
        digits = "";
      }
      if (active) show(null);
    }
    function cancel() {
      firstG = undefined;
      scroller.stop();
      clear();
    }
    function choose(number: number) {
      clear();
      if (!shortcutBlocked()) onChoose(number - 1);
    }

    function handleHint(event: KeyboardEvent, current: HintSession, letter: string | undefined) {
      if (event.key === "Shift") return;
      if (event.key === "Tab") return clear();

      // Consume even unmatched keys before they reach a focused control or the toolbar.
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "Escape") return clear();
      if (event.key === "Backspace") {
        if (!current.prefix) return clear();
        show({ ...current, prefix: current.prefix.slice(0, -1) });
        return;
      }
      if (!letter) return;
      const prefix = current.prefix + letter;
      const match = current.hints.find((hint) => hint.label.startsWith(prefix));
      if (!match) return;
      if (match.label !== prefix) {
        show({ ...current, prefix });
        return;
      }
      clear();
      activateHint(match);
    }

    function handleDigit(event: KeyboardEvent, digit: string) {
      const next = digits + digit;
      const number = next === "0" ? 10 : Number(next);
      clear();
      if (number < 1 || number > actionCount) return;
      event.preventDefault();
      if (next !== "0" && number * 10 <= actionCount) {
        digits = next;
        timer = window.setTimeout(() => choose(number), sequenceDelay);
      } else choose(number);
    }

    function keydown(event: KeyboardEvent) {
      const command = shortcutCommand(event, Boolean(active));
      const doubleG = firstG !== undefined && event.timeStamp - firstG < sequenceDelay;
      firstG = undefined;
      if (!command) return;
      if (command.kind === "cancel") return cancel();
      if (command.kind === "toolbar") {
        cancel();
        event.preventDefault();
        if (!event.repeat) command.control.click();
        return;
      }
      if (!enabled) return;
      if (command.kind === "hint") {
        if (active) handleHint(event, active, command.letter);
        return;
      }
      if (command.kind !== "scroll" && command.kind !== "page") {
        if (event.repeat) return;
        scroller.stop();
      }
      if (command.kind === "action") return handleDigit(event, command.digit);

      clear();
      const panel = panelNavigation(panelId(document.activeElement) ?? lastPanel.current);
      if (command.kind === "hints") {
        const hints = collectLinkHints(command.all ? document : panel?.root);
        if (!hints.length) return;
        event.preventDefault();
        show({ hints, prefix: "" });
        return;
      }
      if (!panel) return;
      event.preventDefault();
      switch (command.kind) {
        case "focus":
          return panel.focus(command.direction);
        case "scroll":
          return scroller.scroll(
            panel.scrollArea(command.direction),
            command.direction,
            event.repeat,
          );
        case "page":
          return scroller.page(panel.verticalArea, command.down, event.repeat);
        case "edge":
          if (command.bottom || doubleG) scroller.edge(panel.verticalArea, command.bottom);
          else firstG = event.timeStamp;
      }
    }

    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    window.addEventListener("keydown", keydown, options);
    function rememberPanel(event: Event) {
      lastPanel.current = panelId(event.target) ?? lastPanel.current;
      cancel();
    }
    window.addEventListener("pointerdown", rememberPanel, options);
    window.addEventListener("focusin", rememberPanel, options);
    window.addEventListener("scroll", clear, options);
    window.addEventListener("wheel", cancel, { ...options, passive: true });
    for (const type of ["blur", "click", "compositionstart", "resize"])
      window.addEventListener(type, cancel, options);
    return () => {
      listeners.abort();
      cancel();
    };
  }, [actions, enabled, onChoose, scene?.main, scene?.stats, scene?.objects]);

  return session;
}
