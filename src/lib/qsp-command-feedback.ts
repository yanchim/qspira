type Result = (success: boolean, message?: string) => void;

/** Tracks one submitted command across QSP prompts, waits, and file callbacks. */
export class QspCommandFeedback {
  private pending = 0;
  private sequence = 0;
  private notify: Result;
  constructor(notify: Result) {
    this.notify = notify;
  }
  get active() {
    return this.pending > 0;
  }
  dispose() {
    this.pending = 0;
    this.sequence++;
  }
  fail(message: string) {
    if (!this.active) return;
    // Reporting a script error must still let its pending file callback finish.
    this.pending = 0;
    this.notify(false, message);
  }
  run(action: () => unknown) {
    this.dispose();
    this.pending = 1;
    this.finish(action, this.sequence);
  }
  suspend<T extends unknown[]>(action: (...args: T) => void): (...args: T) => void {
    if (!this.active) return action;
    this.pending++;
    const sequence = this.sequence;
    let resumed = false;
    return (...args) => {
      if (resumed || sequence !== this.sequence) return;
      resumed = true;
      this.finish(() => action(...args), sequence);
    };
  }
  private finish(action: () => unknown, sequence: number) {
    try {
      const result = action();
      if (result instanceof Promise) {
        void result.then(
          () => this.complete(sequence),
          (error: unknown) => {
            if (sequence === this.sequence) this.fail(String(error));
          },
        );
        return;
      }
    } catch (error) {
      this.fail(String(error));
    }
    this.complete(sequence);
  }
  private complete(sequence: number) {
    if (!this.active || sequence !== this.sequence) return;
    if (--this.pending === 0) this.notify(true);
  }
}
