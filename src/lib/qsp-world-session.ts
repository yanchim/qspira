import type { QspEngine } from "./qsp-engine/contracts.ts";
import { QspResources } from "./qsp-resources.ts";
import { gameSaveKey } from "./qsp-save-key.ts";
import { QspSaveSession, type SaveEvents } from "./qsp-save-session.ts";
import { getSave, putSave } from "./qsp-saves.ts";
import { openQspWorld } from "./qsp-startup.ts";

type WorldEvents = SaveEvents & {
  opened(name: string, saves: QspSaveSession): void;
};

/** A single running engine can open several worlds, each with its own save library. */
export class QspWorldSession {
  name = "";
  saves?: QspSaveSession;
  private active = true;
  private engine: QspEngine;
  private events: WorldEvents;
  readonly resources: QspResources;

  constructor(engine: QspEngine, events: WorldEvents, resources = new QspResources()) {
    this.engine = engine;
    this.events = events;
    this.resources = resources;
  }

  async open(name: string, data: ArrayBuffer, path = name, source = this.resources.paths) {
    const key = await gameSaveKey(data, this.engine.id);
    if (!this.active) return;
    await openQspWorld(this.engine, data);
    if (!this.active) return;
    this.saves?.replaceWorld();
    this.resources.enterWorld(path, source);
    this.name = name;
    this.saves = new QspSaveSession(
      key,
      this.engine,
      {
        get: getSave,
        put: (game, path, bytes, overwrite) => putSave(game, path, bytes, overwrite, name),
      },
      this.events,
    );
    this.events.opened(name, this.saves);
  }

  dispose() {
    this.active = false;
    this.saves?.dispose();
    this.resources.clear();
  }
}
