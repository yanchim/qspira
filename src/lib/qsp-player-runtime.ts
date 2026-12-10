import { LatestRequest } from "./latest-request";
import { QspAudio } from "./qsp-audio";
import { QspCommandFeedback } from "./qsp-command-feedback";
import { bindQspEvents, type QspEventSink } from "./qsp-engine-events";
import type { EnginePreference, QspEngine } from "./qsp-engine/contracts";
import { loadQspEngine } from "./qsp-engine/load";
import { selectEngine } from "./qsp-engine/selection";
import {
  QspResources,
  type FindResource,
  type ResourceFile,
  type ResourceFolder,
  type ResourcePaths,
} from "./qsp-resources";
import type { SaveEvents } from "./qsp-save-session";
import { QspScheduler } from "./qsp-scheduler";
import { formatQspError, restartQspGame } from "./qsp-startup";
import { QspWorldSession } from "./qsp-world-session";

export type QspGameSource = {
  desktopPath?: string;
  name: string;
  read: () => Promise<ArrayBuffer>;
  folder: ResourceFolder;
  release?: () => void;
};

export type QspRuntimeEvents = QspEventSink &
  Pick<SaveEvents, "showManager"> &
  Required<Pick<SaveEvents, "notify">> & {
    opening(name: string, replacing: boolean): void;
    installed(world: QspWorldSession, version: string): void;
    opened(world: QspWorldSession): void;
    ready(message: string): void;
    failed(name: string, error: unknown, retained: boolean): void;
    stopped(error: WebAssembly.RuntimeError): void;
    resourcesChanged(paths: ResourcePaths): void;
    busy(value: boolean, game?: { manualSaveDisabled: boolean; backgroundPath: string }): void;
  };

type RunningGame = {
  api: QspEngine;
  world: QspWorldSession;
  scheduler: QspScheduler;
  command: QspCommandFeedback;
  release?: () => void;
};

/** Owns candidate and installed engines, their timers, media, and resource grants. */
export class QspPlayerRuntime {
  private readonly audio = new QspAudio();
  private readonly opening = new LatestRequest();
  private discardCandidate?: () => void;
  private running?: RunningGame;
  private currentResources = new QspResources();

  constructor(
    private readonly readResource: (file: ResourceFile) => Promise<ArrayBuffer>,
    private readonly findResource?: FindResource,
  ) {}

  get api() {
    return this.running?.api;
  }
  get world() {
    return this.running?.world;
  }
  get resources() {
    return this.currentResources;
  }
  resolveResource = (path: string) => this.resources.resolve(path);

  setMuted(muted: boolean) {
    this.audio.setMuted(muted);
  }

  replaceResources(folder: ResourceFolder) {
    this.audio.close();
    this.resources.replace(folder.entries, folder.desktopRoot, folder.release);
  }

  private stopGame() {
    const running = this.running;
    this.running = undefined;
    running?.command.dispose();
    running?.scheduler.dispose();
    this.audio.close();
    if (running) running.world.dispose();
    else this.resources.clear();
    running?.api.dispose();
    running?.release?.();
  }

  dispose() {
    this.opening.cancel();
    this.discardCandidate?.();
    this.discardCandidate = undefined;
    this.stopGame();
  }

  async open(game: QspGameSource, preference: EnginePreference, events: QspRuntimeEvents) {
    this.discardCandidate?.();
    const selected = this.opening.start();
    const resources = new QspResources(
      undefined,
      this.findResource && {
        find: this.findResource,
        changed: events.resourcesChanged,
      },
    );
    let released = false;
    const discard = () => {
      if (released) return;
      released = true;
      resources.clear();
      game.release?.();
    };
    this.discardCandidate = discard;

    let api: QspEngine | undefined;
    let world: QspWorldSession | undefined;
    let installed = false;
    const current = () => api !== undefined && this.api === api;
    try {
      resources.replace(game.folder.entries, game.folder.desktopRoot, game.folder.release);
      const engine = selectEngine(preference, game.name, resources.paths);
      events.opening(game.name, Boolean(this.api));
      const data = await game.read().catch((error) => {
        throw new Error(`Could not read ${game.name}: ${String(error)}`, { cause: error });
      });
      if (!selected()) return;
      const engineApi = await loadQspEngine(
        engine,
        (value) => {
          if (!current()) return;
          if (value) {
            events.busy(true);
            return;
          }
          const manualSaveDisabled = engineApi.readVariable("nosave") !== 0;
          const backgroundPath = engineApi.readVariable("$backimage");
          if (!current()) return;
          resources.prepare(backgroundPath);
          events.busy(false, { manualSaveDisabled, backgroundPath });
        },
        (error) => {
          if (!current()) return;
          this.stopGame();
          events.stopped(error);
        },
      ).catch((error) => {
        throw new Error(`Could not initialize the QSP engine: ${String(error)}`, { cause: error });
      });
      api = engineApi;
      if (!selected()) return;
      const nextWorld = new QspWorldSession(
        api,
        {
          status: events.status,
          notify: events.notify,
          showManager: events.showManager,
          opened: () => {
            if (!current()) return;
            this.audio.close();
            events.opened(nextWorld);
          },
        },
        resources,
      );
      world = nextWorld;

      // Keep playing the current world until the new file has been accepted.
      await world.open(game.name, data, game.desktopPath);
      if (!selected()) return;
      const scheduler = new QspScheduler(() => {
        if (!engineApi.busy)
          void engineApi.execCounter().catch((error: unknown) => {
            if (current()) events.status(`Could not run timer: ${String(error)}`);
          });
      });
      const command = new QspCommandFeedback((success, message) => {
        const title = success ? "Command executed" : "Command failed";
        events.status(success ? "Command executed." : (message ?? "Command failed."));
        events.notify(success ? "success" : "error", title, message);
      });
      this.stopGame();
      this.running = { api, world, scheduler, command, release: game.release };
      this.currentResources = resources;
      this.discardCandidate = undefined;
      installed = true;
      events.installed(world, api.version());

      const updateHtml = bindQspEvents({
        api,
        world,
        audio: this.audio,
        scheduler,
        command,
        current,
        readResource: this.readResource,
        findResource: this.findResource,
        events,
      });
      const startupError = await restartQspGame(api);
      if (!current()) return;
      updateHtml();
      if (current()) events.ready(startupError ? formatQspError(startupError) : "Game started.");
    } catch (error) {
      if (installed ? !current() : !selected()) return;
      if (installed) this.stopGame();
      events.failed(game.name, error, Boolean(this.api));
    } finally {
      if (!installed) {
        if (this.discardCandidate === discard) this.discardCandidate = undefined;
        world?.dispose();
        discard();
        api?.dispose();
      }
    }
  }
}
