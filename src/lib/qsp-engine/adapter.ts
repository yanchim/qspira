import { formatQspError } from "../qsp-startup.ts";
import {
  QspPanel,
  type EngineId,
  type QspEngine,
  type QspErrorData,
  type QspEvents,
  type QspScalar,
} from "./contracts.ts";
import { setInputText } from "./input.ts";
import {
  QspEngineInstances,
  type CreateInstance,
  type MaybePromise,
  type RawQspEngine,
} from "./instances.ts";

export type { QspInstance, RawQspEngine } from "./instances.ts";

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
  const instances = new QspEngineInstances({ raw, cleanup });
  let draftWrite: Promise<void> | undefined;
  let game: ArrayBuffer | undefined;
  let loadRequest: RawQspEngine | undefined;
  const pending = new Set<{ owner: RawQspEngine; reject(reason: Error): void; retire(): void }>();
  const idle = new Set<() => void>();
  const callbacks = new Set<object>();
  const callbackWaiters = new Set<() => void>();
  const viewListeners = new Set<QspEvents["view"]>();
  const savedViewRequests = new Map<RawQspEngine, object>();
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
        if (!instances.active || Array.from(callbacks).every((token) => baseline.has(token))) {
          callbackWaiters.delete(check);
          resolve();
        }
      };
      callbackWaiters.add(check);
      check();
    });
  }
  const cancelled = () => new Error("This game session has ended.");
  function emitView(owner: RawQspEngine, path: unknown) {
    const origin = savedViewRequests.delete(owner) ? "save" : "script";
    for (const listener of Array.from(viewListeners)) listener(String(path ?? ""), origin);
  }
  instances.on("view", emitView, emitView);

  function stop(reason: Error) {
    instances.retire();
    game = undefined;
    loadRequest = undefined;
    for (const operation of pending) operation.reject(reason);
    pending.clear();
    callbacks.clear();
    for (const check of Array.from(callbackWaiters)) check();
    for (const resolve of idle) resolve();
    idle.clear();
    viewListeners.clear();
    savedViewRequests.clear();
  }
  function handleTrap(error: unknown) {
    if (!(error instanceof WebAssembly.RuntimeError)) return false;
    if (instances.active) {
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
    if (!instances.active) return Promise.reject(cancelled());
    // A draft write cannot call game handlers. Let it restore the handler list
    // before another operation (including a save) can observe the intermediate state.
    const previousWrite = draftWrite;
    return new Promise<T | undefined>((resolve, reject) => {
      const operation = { owner: instances.raw, reject, retire: () => resolve(retired) };
      pending.add(operation);
      const baseline = new Set(callbacks);
      async function execute() {
        try {
          changed();
          if (previousWrite) {
            await previousWrite;
            if (!instances.owns(operation.owner)) throw cancelled();
          }
          const value = await action();
          if (instances.active && id === "legacy") await waitForCallbacks(baseline);
          return value;
        } catch (error) {
          if (instances.owns(operation.owner)) handleTrap(error);
          throw error;
        } finally {
          if (pending.delete(operation) && instances.active) changed();
        }
      }
      void execute().then(
        (value) => (instances.active ? resolve(value) : reject(cancelled())),
        reject,
      );
    });
  }
  function nameFor(name: string) {
    return id === "modern" && !name.startsWith("$") && !name.startsWith("#") ? `#${name}` : name;
  }
  async function readSave(data: ArrayBuffer) {
    if (!instances.active) throw cancelled();
    const owner = instances.raw;
    // The engine emits the saved VIEW slot once, before executing $ONGLOAD.
    const viewRequest = {};
    savedViewRequests.set(owner, viewRequest);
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
      if (savedViewRequests.get(owner) === viewRequest) savedViewRequests.delete(owner);
      owner.off("error", capture);
      owner.off("timer", accepted);
    }
  }
  function readScalar<Name extends string>(name: Name, read: () => unknown): QspScalar<Name> {
    let value: unknown;
    if (instances.active) {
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
      if (!instances.active) return;
      if (event === "view") {
        viewListeners.add(listener as QspEvents["view"]);
        return;
      }
      instances.on(event, listener, (owner, ...args) => {
        const emit = listener as (...args: unknown[]) => void;
        const index = callbackIndex[event];
        if (
          (id === "legacy" || event === "load_save") &&
          index !== undefined &&
          typeof args[index] === "function"
        ) {
          const respond = args[index] as (...values: unknown[]) => void;
          if (event === "load_save") loadRequest = owner;
          const token = {};
          callbacks.add(token);
          let resumed = false;
          args[index] = (...values: unknown[]) => {
            if (!instances.active || resumed) return;
            resumed = true;
            try {
              if (event === "load_save" && loadRequest === owner) loadRequest = undefined;
              if (instances.owns(owner)) respond(...values);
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
      });
    },
    off(event, listener) {
      if (event === "view") {
        viewListeners.delete(listener as QspEvents["view"]);
        return;
      }
      instances.off(event, listener);
    },
    version: () => (instances.active ? instances.raw.version() : ""),
    readVariable: (name) => readScalar(name, () => instances.raw.readVariable(nameFor(name))),
    readVariableByKey: (name, key) =>
      readScalar(name, () => instances.raw.readVariableByKey(nameFor(name), key)),
    openGame(data, isNewGame) {
      if (!createInstance || !isNewGame) return run(() => instances.raw.openGame(data, isNewGame));
      return run(async () => {
        const owner = instances.raw;
        let valid = true;
        const failed = () => {
          valid = false;
        };
        owner.on("error", failed);
        try {
          await owner.openGame(data, true);
          if (instances.owns(owner) && valid) game = data;
        } finally {
          owner.off("error", failed);
        }
      });
    },
    restartGame: () => run(() => instances.raw.restartGame()),
    saveGame: () => run(() => instances.raw.saveGame(), null),
    loadSave(data) {
      const world = game;
      if (loadRequest === instances.raw && world && createInstance) {
        const debug = readScalar("debug", () => instances.raw.readVariable(nameFor("debug")));
        return run(() =>
          instances.restore(
            world,
            createInstance,
            (owner) => loadRequest === owner,
            async () => {
              // QSP consults the running game's DEBUG flag before it reads the save.
              if (debug) await instances.raw.execCode("DEBUG = 1", false);
              await readSave(data);
            },
          ),
        );
      }
      return readSave(data);
    },
    selectAction: (index) => run(() => instances.raw.selectAction(index)),
    execSelectedAction: () => run(() => instances.raw.execSelectedAction()),
    selectObject: (index) => run(() => instances.raw.selectObject(index)),
    execCode: (code) => run(() => instances.raw.execCode(code)),
    execCounter: () => run(() => instances.raw.execCounter()),
    setInputText(text) {
      const owner = instances.raw;
      const write = run(() => setInputText(owner, text, () => instances.owns(owner)));
      draftWrite = write;
      return write.finally(() => {
        if (draftWrite === write) draftWrite = undefined;
      });
    },
    submitInput: (text) => run(() => instances.raw.updateUserInput(text)),
    whenIdle: () =>
      pending.size ? new Promise<void>((resolve) => idle.add(resolve)) : Promise.resolve(),
    dispose() {
      if (!instances.active) return;
      stop(cancelled());
      changed();
      instances.cleanup();
    },
  };
}
