import type { QspEvents } from "./contracts.ts";

export const callbackIndex: Partial<Record<keyof QspEvents, number>> = {
  menu: 1,
  msg: 1,
  input: 1,
  version: 1,
  wait: 1,
  open_game: 2,
  save_game: 1,
  load_save: 1,
  is_play: 1,
  play_file: 2,
  close_file: 1,
};

// A nested operation must only wait for callbacks started after it began.
// In particular a load can itself be running inside an OPENGAME callback.
export class QspCallbacks {
  private readonly pending = new Set<number>();
  private readonly waiters = new Set<() => void>();
  private revision = 0;

  snapshot() {
    return this.revision;
  }

  start() {
    const token = ++this.revision;
    this.pending.add(token);
    return () => {
      if (this.pending.delete(token)) this.notify();
    };
  }

  waitAfter(snapshot: number) {
    return new Promise<void>((resolve) => {
      const check = () => {
        for (const token of this.pending) if (token > snapshot) return;
        this.waiters.delete(check);
        resolve();
      };
      this.waiters.add(check);
      check();
    });
  }

  clear() {
    this.pending.clear();
    this.notify();
  }

  private notify() {
    for (const check of this.waiters) check();
  }
}
