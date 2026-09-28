import { formatQspError, openQspWorld } from "../qsp-startup.ts";
import {
  QspPanel,
  type EngineId,
  type QspEngine,
  type QspErrorData,
  type QspEvents,
  type QspScalar,
} from "./contracts.ts";

type MaybePromise<T> = T | Promise<T>;
export type RawQspEngine = {
  on<E extends keyof QspEvents>(event: E, listener: QspEvents[E]): void;
  off<E extends keyof QspEvents>(event: E, listener: QspEvents[E]): void;
  version(): string;
  readVariable(name: string): unknown;
  readVariableByKey(name: string, key: string): unknown;
  openGame(data: ArrayBuffer, isNewGame: boolean): MaybePromise<void>;
  restartGame(): MaybePromise<void>;
  saveGame(): MaybePromise<ArrayBuffer | null>;
  loadSave(data: ArrayBuffer): MaybePromise<void>;
  selectAction(index: number): MaybePromise<void>;
  execSelectedAction(): MaybePromise<void>;
  selectObject(index: number): MaybePromise<void>;
  execCode(code: string): MaybePromise<void>;
  execCounter(): MaybePromise<void>;
  updateUserInput(text: string): MaybePromise<void>;
  execLoc(name: string): MaybePromise<void>;
};
export type QspInstance = { raw: RawQspEngine; cleanup(): void };
type CreateInstance = () => Promise<QspInstance>;

/** Normalizes completion, numeric reads, and cancellation without serializing callbacks.
 * Save/load callbacks may reenter a suspended engine, so a global queue would deadlock.
 */
export function adaptQspEngine(
  raw: RawQspEngine,
  id: EngineId,
  cleanup: () => void,
  busyChanged: (busy: boolean) => void = () => {},
  onTrap?: (error: WebAssembly.RuntimeError) => void,
  createInstance?: CreateInstance,
): QspEngine {
  let active = true;
  let game: ArrayBuffer | undefined;
  let loadRequest: RawQspEngine | undefined;
  const pending = new Set<{ owner: RawQspEngine; reject(reason: Error): void; retire(): void }>();
  const idle = new Set<() => void>();
  const listeners = new Map<keyof QspEvents, Map<unknown, (...args: unknown[]) => void>>();
  const callbacks = new Set<object>();
  const callbackWaiters = new Set<() => void>();
  const callbackIndex: Partial<Record<keyof QspEvents, number>> = {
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
  function waitForCallbacks(baseline: Set<object>) {
    return new Promise<void>((resolve) => {
      const check = () => {
        if (!active || Array.from(callbacks).every((token) => baseline.has(token))) {
          callbackWaiters.delete(check);
          resolve();
        }
      };
      callbackWaiters.add(check);
      check();
    });
  }
  const cancelled = () => new Error("This game session has ended.");
  function stop(reason: Error) {
    active = false;
    game = undefined;
    loadRequest = undefined;
    for (const operation of pending) operation.reject(reason);
    pending.clear();
    callbacks.clear();
    for (const check of Array.from(callbackWaiters)) check();
    for (const resolve of idle) resolve();
    idle.clear();
    listeners.clear();
  }
  function handleTrap(error: unknown) {
    if (!(error instanceof WebAssembly.RuntimeError)) return false;
    if (active) {
      // A trap can interrupt a native operation halfway through. Drop the instance
      // without calling back into WASM, even for cleanup or idle-state reads.
      stop(error);
      onTrap?.(error);
    }
    return true;
  }
  function changed() {
    busyChanged(pending.size > 0);
    if (!pending.size) {
      for (const resolve of idle) resolve();
      idle.clear();
    }
  }
  function run(action: () => MaybePromise<void>): Promise<void>;
  function run<T>(action: () => MaybePromise<T>, retired: T): Promise<T>;
  function run<T>(action: () => MaybePromise<T>, retired?: T): Promise<T | undefined> {
    if (!active) return Promise.reject(cancelled());
    return new Promise<T | undefined>((resolve, reject) => {
      const operation = { owner: raw, reject, retire: () => resolve(retired) };
      pending.add(operation);
      const baseline = new Set(callbacks);
      async function execute() {
        try {
          changed();
          const value = await action();
          if (active && id === "legacy") await waitForCallbacks(baseline);
          return value;
        } catch (error) {
          handleTrap(error);
          throw error;
        } finally {
          pending.delete(operation);
          if (active) changed();
        }
      }
      void execute().then((value) => (active ? resolve(value) : reject(cancelled())), reject);
    });
  }
  function nameFor(name: string) {
    return id === "modern" && !name.startsWith("$") && !name.startsWith("#") ? `#${name}` : name;
  }
  async function readSave(data: ArrayBuffer) {
    if (!active) throw cancelled();
    const owner = raw;
    let rejection: QspErrorData | undefined;
    const capture = (error: QspErrorData) => {
      rejection = error;
    };
    // Both engines emit the saved timer after validating the file and before
    // restoring libraries or running $ONGLOAD. Those later errors belong to the restored game.
    const accepted = () => owner.off("error", capture);
    owner.on("error", capture);
    owner.on("timer", accepted);
    try {
      await run(() => owner.loadSave(data));
      if (rejection)
        throw new Error(`The game rejected this save file. ${formatQspError(rejection)}`, {
          cause: rejection,
        });
    } finally {
      owner.off("error", capture);
      owner.off("timer", accepted);
    }
  }
  // OPENGAME suspends its WASM stack. Restoring can itself suspend on
  // INCLIB, INPUT or WAIT. Give the restore its own stack and retire the calling
  // script only when the engine has accepted the save.
  async function restoreScriptSave(data: ArrayBuffer, world: ArrayBuffer, create: CreateInstance) {
    const previous = raw;
    const previousCleanup = cleanup;
    const { raw: next, cleanup: cleanupNext } = await create();
    if (!active || loadRequest !== previous || raw !== previous) {
      cleanupNext();
      throw cancelled();
    }
    try {
      await openQspWorld(next, world);
      if (!active || loadRequest !== previous || raw !== previous) throw cancelled();
      for (const [event, group] of listeners)
        for (const listener of group.values()) next.on(event, listener);
      raw = next;
      cleanup = cleanupNext;
      await readSave(data);
    } catch (error) {
      if (active && !(error instanceof WebAssembly.RuntimeError)) {
        if (raw === next) {
          raw = previous;
          cleanup = previousCleanup;
        }
        cleanupNext();
      }
      throw error;
    }
  }
  function readScalar<Name extends string>(name: Name, read: () => unknown): QspScalar<Name> {
    let value: unknown;
    if (active) {
      try {
        value = read();
      } catch (error) {
        if (!handleTrap(error)) throw error;
      }
    }
    return (
      name.startsWith("$") ? String(value ?? "") : typeof value === "number" ? value : 0
    ) as QspScalar<Name>;
  }
  return {
    id,
    get busy() {
      return pending.size > 0;
    },
    on(event, listener) {
      const guarded = (...args: unknown[]) => {
        if (!active) return;
        const emit = listener as (...args: unknown[]) => void;
        const index = callbackIndex[event];
        if (
          (id === "legacy" || event === "load_save") &&
          index !== undefined &&
          typeof args[index] === "function"
        ) {
          const respond = args[index] as (...values: unknown[]) => void;
          const owner = raw;
          if (event === "load_save") loadRequest = owner;
          const token = {};
          callbacks.add(token);
          let resumed = false;
          args[index] = (...values: unknown[]) => {
            if (!active || resumed) return;
            resumed = true;
            try {
              if (event === "load_save" && loadRequest === owner) loadRequest = undefined;
              if (raw === owner) respond(...values);
              else if (event === "load_save") {
                // The suspended script belongs to the discarded world. Release its
                // callers without executing any statements following OPENGAME.
                for (const operation of pending) {
                  if (operation.owner === owner) {
                    pending.delete(operation);
                    operation.retire();
                  }
                }
                changed();
              }
            } catch (error) {
              if (!handleTrap(error)) throw error;
            } finally {
              callbacks.delete(token);
              for (const check of Array.from(callbackWaiters)) check();
            }
          };
        }
        if (event === "panel_visibility") {
          if (id === "legacy") emit(args[0], Boolean(args[1]));
          else
            for (const [bit, panel] of [
              [1, QspPanel.MAIN],
              [2, QspPanel.STAT],
              [4, QspPanel.ACTS],
              [8, QspPanel.OBJS],
              [16, QspPanel.INPUT],
              [32, QspPanel.VIEW],
            ])
              if ((Number(args[0]) & bit) !== 0) emit(panel, Boolean(args[1]));
        } else emit(...args);
      };
      let group = listeners.get(event);
      if (!group) {
        group = new Map();
        listeners.set(event, group);
      }
      group.set(listener, guarded);
      raw.on(event, guarded as typeof listener);
    },
    off(event, listener) {
      const group = listeners.get(event);
      const guarded = group?.get(listener);
      if (guarded) {
        raw.off(event, guarded as typeof listener);
        group?.delete(listener);
      }
    },
    version: () => (active ? raw.version() : ""),
    readVariable: (name) => readScalar(name, () => raw.readVariable(nameFor(name))),
    readVariableByKey: (name, key) =>
      readScalar(name, () => raw.readVariableByKey(nameFor(name), key)),
    openGame(data, isNewGame) {
      if (!createInstance || !isNewGame) return run(() => raw.openGame(data, isNewGame));
      return run(async () => {
        const owner = raw;
        let valid = true;
        const failed = () => {
          valid = false;
        };
        owner.on("error", failed);
        try {
          await owner.openGame(data, true);
          if (active && raw === owner && valid) game = data;
        } finally {
          owner.off("error", failed);
        }
      });
    },
    restartGame: () => run(() => raw.restartGame()),
    saveGame: () => run(() => raw.saveGame(), null),
    loadSave(data) {
      const world = game;
      if (loadRequest === raw && world && createInstance)
        return run(() => restoreScriptSave(data, world, createInstance));
      return readSave(data);
    },
    selectAction: (index) => run(() => raw.selectAction(index)),
    execSelectedAction: () => run(() => raw.execSelectedAction()),
    selectObject: (index) => run(() => raw.selectObject(index)),
    execCode: (code) => run(() => raw.execCode(code)),
    execCounter: () => run(() => raw.execCounter()),
    updateUserInput: (text) => run(() => raw.updateUserInput(text)),
    execLoc: (name) => run(() => raw.execLoc(name)),
    whenIdle: () =>
      pending.size ? new Promise<void>((resolve) => idle.add(resolve)) : Promise.resolve(),
    dispose() {
      if (!active) return;
      stop(cancelled());
      changed();
      cleanup();
    },
  };
}
