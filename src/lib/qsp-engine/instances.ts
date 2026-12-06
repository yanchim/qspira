import { openQspWorld } from "../qsp-startup.ts";
import type { QspEvents } from "./contracts.ts";

export type MaybePromise<T> = T | Promise<T>;
type RawQspEvents = Omit<QspEvents, "view"> & { view: (path: string) => void };
export type RawQspEngine = {
  on<E extends keyof RawQspEvents>(event: E, listener: RawQspEvents[E]): void;
  off<E extends keyof RawQspEvents>(event: E, listener: RawQspEvents[E]): void;
  version(): string;
  readVariable(name: string): unknown;
  readVariableSize(name: string): number;
  readVariableByKey(name: string, key: string): unknown;
  openGame(data: ArrayBuffer, isNewGame: boolean): MaybePromise<void>;
  restartGame(): MaybePromise<void>;
  saveGame(): MaybePromise<ArrayBuffer | null>;
  loadSave(data: ArrayBuffer): MaybePromise<void>;
  selectAction(index: number): MaybePromise<void>;
  execSelectedAction(): MaybePromise<void>;
  selectObject(index: number): MaybePromise<void>;
  execCode(code: string, refresh?: boolean): MaybePromise<void>;
  execCounter(): MaybePromise<void>;
  updateUserInput(text: string): MaybePromise<void>;
};
export type QspInstance = { raw: RawQspEngine; cleanup(): void };
export type CreateInstance = () => Promise<QspInstance>;

type EventName = keyof RawQspEvents;
type EventHandler = (...args: unknown[]) => void;
type Subscription = {
  dispatch(owner: RawQspEngine, ...args: unknown[]): void;
  bound?: EventHandler;
};

/** Owns the active WASM instance and the event bindings transferred during a restore. */
export class QspEngineInstances {
  private readonly subscriptions = new Map<EventName, Map<unknown, Subscription>>();
  private instance: QspInstance;
  private stopped = false;

  constructor(instance: QspInstance) {
    this.instance = instance;
  }

  get raw() {
    return this.instance.raw;
  }

  get active() {
    return !this.stopped;
  }

  owns(owner: RawQspEngine) {
    return this.active && this.raw === owner;
  }

  private attach(event: EventName, subscription: Subscription) {
    const owner = this.raw;
    const bound: EventHandler = (...args) => {
      if (subscription.bound === bound && this.owns(owner)) {
        subscription.dispatch(owner, ...args);
      }
    };
    subscription.bound = bound;
    owner.on(event, bound);
  }

  private detach(event: EventName, subscription: Subscription) {
    const bound = subscription.bound;
    subscription.bound = undefined;
    if (bound) this.raw.off(event, bound);
  }

  on(event: EventName, key: unknown, dispatch: Subscription["dispatch"]) {
    let group = this.subscriptions.get(event);
    if (!group) {
      group = new Map();
      this.subscriptions.set(event, group);
    }
    if (!this.active || group.has(key)) return;
    const subscription = { dispatch };
    group.set(key, subscription);
    this.attach(event, subscription);
  }

  off(event: EventName, key: unknown) {
    const group = this.subscriptions.get(event);
    const subscription = group?.get(key);
    if (!subscription) return;
    this.detach(event, subscription);
    group?.delete(key);
  }

  private detachAll() {
    for (const [event, group] of this.subscriptions)
      for (const subscription of group.values()) this.detach(event, subscription);
  }

  private activate(next: QspInstance) {
    this.detachAll();
    this.instance = next;
    for (const [event, group] of this.subscriptions)
      for (const subscription of group.values()) this.attach(event, subscription);
  }

  retire() {
    this.stopped = true;
    this.detachAll();
    this.subscriptions.clear();
  }

  cleanup() {
    this.instance.cleanup();
  }

  async restore(
    world: ArrayBuffer,
    create: CreateInstance,
    isPending: (owner: RawQspEngine) => boolean,
    load: () => Promise<void>,
  ) {
    const previous = this.instance;
    let next: QspInstance | undefined;
    let installed = false;
    const checkPending = () => {
      if (!this.owns(previous.raw) || !isPending(previous.raw))
        throw new Error("This game session has ended.");
    };
    try {
      next = await create();
      checkPending();
      await openQspWorld(next.raw, world);
      checkPending();
      installed = true;
      this.activate(next);
      await load();
      // The previous native stack is suspended in OPENGAME. Its listeners are
      // detached, and dropping the instance lets it retire without resuming WASM.
    } catch (error) {
      if (!installed && error instanceof WebAssembly.RuntimeError)
        throw new Error(`Could not prepare the restore engine: ${error.message}`, { cause: error });
      if (!(error instanceof WebAssembly.RuntimeError)) {
        if (!installed) next?.cleanup();
        else if (next && this.owns(next.raw)) {
          this.activate(previous);
          next.cleanup();
        }
      }
      throw error;
    }
  }
}
