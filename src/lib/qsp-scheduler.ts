/** Timers belong to one engine instance and cannot outlive it. */
export class QspScheduler {
  private interval: ReturnType<typeof setInterval> | undefined;
  private waits = new Set<ReturnType<typeof setTimeout>>();
  private active = true;
  private tick: () => void;

  constructor(tick: () => void) {
    this.tick = tick;
  }

  setTimer(ms: number) {
    if (this.interval !== undefined) clearInterval(this.interval);
    this.interval = undefined;
    if (this.active && ms > 0)
      this.interval = setInterval(() => {
        if (this.active) this.tick();
      }, ms);
  }

  wait(ms: number, complete: () => void) {
    if (!this.active) return;
    const timeout = setTimeout(
      () => {
        this.waits.delete(timeout);
        if (this.active) complete();
      },
      Math.max(0, ms),
    );
    this.waits.add(timeout);
  }

  dispose() {
    this.active = false;
    this.setTimer(0);
    for (const timeout of this.waits) clearTimeout(timeout);
    this.waits.clear();
  }
}
