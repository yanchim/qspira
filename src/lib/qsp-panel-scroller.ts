import { directions, type DirectionKey } from "./qsp-panel-navigation";

/** One animation per workspace. Holding a key replenishes the current step without queuing more. */
export function createPanelScroller() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let pending:
    | { area: HTMLElement; key: DirectionKey; remaining: number; time: number }
    | undefined;
  let frame: number;

  function stop() {
    if (pending) window.cancelAnimationFrame(frame);
    pending = undefined;
  }

  function move(area: HTMLElement, key: DirectionKey, distance: number) {
    const [dx, dy] = directions[key];
    area.scrollBy({ left: dx * distance, top: dy * distance, behavior: "instant" });
  }

  function advance(time: number) {
    if (!pending || !pending.area.isConnected) return stop();
    const { area, key, remaining } = pending;
    const elapsed = Math.max(0, time - pending.time);
    // Ease toward the destination at the same rate on different refresh rates.
    const distance = Math.ceil(remaining * (1 - Math.exp(-elapsed / 48)));
    move(area, key, distance);
    pending.time = time;
    pending.remaining -= distance;
    if (pending.remaining > 0) frame = window.requestAnimationFrame(advance);
    else pending = undefined;
  }

  function scroll(area: HTMLElement | undefined, key: DirectionKey, repeat: boolean, step = 64) {
    if (!area || reducedMotion.matches) {
      stop();
      if (area) move(area, key, step);
      return;
    }
    if (pending?.area === area && pending.key === key) {
      pending.remaining = repeat ? Math.max(step, pending.remaining) : pending.remaining + step;
      return;
    }
    stop();
    pending = { area, key, remaining: step, time: window.performance.now() };
    frame = window.requestAnimationFrame(advance);
  }

  return {
    scroll,
    stop,
    page(area: HTMLElement, down: boolean, repeat: boolean) {
      scroll(area, down ? "J" : "K", repeat, Math.round(area.clientHeight / 2));
    },
    edge(area: HTMLElement, bottom: boolean) {
      const distance = bottom
        ? area.scrollHeight - area.clientHeight - area.scrollTop
        : area.scrollTop;
      scroll(area, bottom ? "J" : "K", false, Math.max(0, Math.ceil(distance)));
    },
  };
}
