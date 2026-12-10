import type { QspSave } from "./qsp-saves";

export type SaveMode = "save" | "load";
type SaveEngine = {
  readVariable(name: "nosave"): number;
  saveGame(): ArrayBuffer | null | Promise<ArrayBuffer | null>;
  loadSave(data: ArrayBuffer): void | Promise<void>;
};
type SaveStore = {
  get(game: string, name: string): Promise<QspSave | undefined>;
  put(game: string, name: string, data: ArrayBuffer, overwrite: boolean): Promise<void>;
};
type SaveCompletion = (failure?: string) => void;

export type SaveEvents = {
  status(message: string): void;
  showManager(mode: SaveMode, onClose: () => void): void;
  notify?(type: "success" | "warning" | "error", title: string, description?: string): void;
};

/** Owns save requests and their library for one loaded world. */
export class QspSaveSession {
  readonly game: string;
  readonly desktopPath?: string;
  private engine: SaveEngine;
  private store: SaveStore;
  private events: SaveEvents;
  private state: "active" | "replaced" | "disposed" = "active";
  private errors = 0;
  private loadWarnings?: Set<string>;
  private pending: SaveCompletion[] = [];

  constructor(
    game: string,
    engine: SaveEngine,
    store: SaveStore,
    events: SaveEvents,
    desktopPath?: string,
  ) {
    this.desktopPath = desktopPath;
    this.game = game;
    this.engine = engine;
    this.store = store;
    this.events = events;
  }

  recordError(message: string) {
    this.errors += 1;
    this.recordLoadWarning(message);
  }

  recordLoadWarning(message: string) {
    this.loadWarnings?.add(message);
  }

  private get active() {
    return this.state === "active";
  }

  replaceWorld() {
    // An OPENQST inside a save/load hook still needs to finish its native callback.
    this.state = "replaced";
  }

  dispose() {
    this.state = "disposed";
    // Resuming a suspended command after engine cleanup accesses a dead instance.
    this.pending.length = 0;
  }

  private requireActive() {
    if (!this.active) throw new Error("This game session has ended.");
  }

  async save(name: string, overwrite: boolean, store: Pick<SaveStore, "put"> = this.store) {
    this.requireActive();
    if (!this.pending.length && this.engine.readVariable("nosave"))
      throw new Error("Manual saving is disabled by the game.");
    try {
      await this.write(name, overwrite, store);
    } finally {
      this.finishReplacedRequest();
    }
  }

  private async write(
    name: string,
    overwrite: boolean,
    store: Pick<SaveStore, "put"> = this.store,
  ) {
    const errors = this.errors;
    const data = await this.engine.saveGame();
    this.requireActive();
    if (this.errors !== errors || !data) throw new Error("The game could not create a save.");
    await store.put(this.game, name, data, overwrite);
    if (this.active) {
      this.events.status(`Saved ${name}.`);
      this.events.notify?.("success", "Game saved", name);
    }
  }

  async load(save: QspSave) {
    this.requireActive();
    if (save.game !== this.game) throw new Error("Open the matching game first.");
    const warnings = new Set<string>();
    const outer = this.loadWarnings;
    this.loadWarnings = warnings;
    try {
      await this.engine.loadSave(save.data);
    } finally {
      this.loadWarnings = outer;
      this.finishReplacedRequest();
    }
    this.requireActive();
    if (outer) {
      // A load started by $ONGLOAD is part of the enclosing restore.
      for (const message of warnings) outer.add(`${save.name}: ${message}`);
      return;
    }
    if (warnings.size) {
      const title = `Loaded ${save.name} with warnings`;
      const detail = [...warnings].join("\n");
      this.events.status(`${title}. ${detail}`);
      this.events.notify?.("warning", title, detail);
      return;
    }
    this.events.status(`Loaded ${save.name}.`);
    this.events.notify?.("success", "Game loaded", save.name);
  }

  private finishReplacedRequest() {
    if (this.state === "replaced") this.pending.pop()?.();
  }

  private finish(done: SaveCompletion, failure?: string) {
    if (!this.active || this.pending.at(-1) !== done) return;
    this.pending.pop();
    done(failure);
  }

  private prompt(mode: SaveMode, done: SaveCompletion) {
    this.events.showManager(mode, () => this.finish(done));
  }

  onSave = async (path: string, done: SaveCompletion): Promise<void> => {
    if (!this.active) return;
    if (!path) {
      this.pending.push(done);
      this.prompt("save", done);
      return;
    }
    let failure: string | undefined;
    try {
      await this.write(path, true);
    } catch (error) {
      if (this.active) {
        failure = `Could not save game: ${String(error)}`;
        this.events.status(failure);
        this.events.notify?.("error", "Could not save game", String(error));
      }
    } finally {
      if (this.state !== "disposed") done(failure);
    }
  };

  onLoad = async (path: string, done: SaveCompletion): Promise<void> => {
    if (!this.active) return;
    this.pending.push(done);
    if (!path) {
      this.prompt("load", done);
      return;
    }
    try {
      const save = await this.store.get(this.game, path);
      if (!this.active || this.pending.at(-1) !== done) return;
      if (!save) {
        this.events.status(`Save not found: ${path}. Import it or choose another save.`);
        this.prompt("load", done);
        return;
      }
      await this.load(save);
      this.finish(done);
    } catch (error) {
      if (this.active && this.pending.at(-1) === done) {
        const message = `Could not load save: ${String(error)}`;
        this.recordLoadWarning(message);
        this.events.status(message);
        this.events.notify?.("error", "Could not load save", String(error));
        this.finish(done, message);
      }
    }
  };
}
