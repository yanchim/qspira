import type { QspAudio } from "./qsp-audio";
import type { QspCommandFeedback } from "./qsp-command-feedback";
import type { QspPrompt } from "./qsp-dialog";
import type {
  QspEngine,
  QspErrorData,
  QspListItem,
  QspViewOrigin,
} from "./qsp-engine/contracts.ts";
import type { FindResource, ResourceFile } from "./qsp-resources";
import type { SaveEvents } from "./qsp-save-session";
import type { QspScheduler } from "./qsp-scheduler";
import { formatQspError } from "./qsp-startup";
import { plainText } from "./qsp-text";
import type { QspWorldSession } from "./qsp-world-session";

export type QspEventSink = Required<Pick<SaveEvents, "notify">> & {
  main(text: string): void;
  stats(text: string): void;
  actions(items: QspListItem[]): void;
  objects(items: QspListItem[]): void;
  input(text: string): void;
  panel(panel: number, shown: boolean): void;
  html(enabled: boolean): void;
  dialog(prompt: QspPrompt, callback: (value?: string | number) => void): void;
  consumeConsole(): boolean;
  view(path: string, origin: QspViewOrigin): void;
};

/** Translates engine callbacks into platform services and UI-independent events. */
export function bindQspEvents({
  api,
  audio,
  command,
  scheduler,
  world,
  current,
  readResource,
  findResource,
  events,
}: {
  api: QspEngine;
  audio: QspAudio;
  command: QspCommandFeedback;
  scheduler: QspScheduler;
  world: QspWorldSession;
  current: () => boolean;
  readResource: (file: ResourceFile) => Promise<ArrayBuffer>;
  findResource?: FindResource;
  events: QspEventSink;
}) {
  const { resources } = world;
  const updateHtml = () => {
    events.html(api.readVariable("usehtml") !== 0);
  };
  api.on("main_changed", (text) => {
    resources.prepareMarkup(text);
    events.main(text);
    updateHtml();
  });
  api.on("stats_changed", (text) => {
    resources.prepareMarkup(text);
    events.stats(text);
    updateHtml();
  });
  api.on("actions_changed", (items) => {
    resources.prepareList(items);
    events.actions(items);
    updateHtml();
  });
  api.on("objects_changed", (items) => {
    resources.prepareList(items);
    events.objects(items);
    updateHtml();
  });
  api.on("panel_visibility", (panel, shown) => {
    // WASM 1.5.1 emits 0/1 despite declaring this value as a boolean.
    events.panel(panel, Boolean(shown));
  });
  api.on("user_input", events.input);
  api.on("error", (error: QspErrorData) => {
    const message = formatQspError(error);
    const restoring = world.saves?.recordError(message);
    if (command.active) command.fail(message);
    else if (!restoring) events.notify("error", "Game script error", message);
  });
  api.on("version", (type, respond) => {
    respond(type === "player" ? "Qspira" : type === "platform" ? "browser" : api.version());
  });
  api.on("msg", (message, close) => {
    const html = api.readVariable("usehtml") !== 0;
    if (html) resources.prepareMarkup(message);
    events.dialog(
      { kind: "message", text: message, html },
      command.suspend(() => close()),
    );
  });
  api.on("input", (message, respond) => {
    const isConsole = events.consumeConsole();
    const callback = command.suspend((value?: string | number) => {
      const input = typeof value === "string" ? value : "";
      if (isConsole && input.trim())
        command.run(() => {
          respond(input);
          return api.whenIdle();
        });
      else respond(input);
    });
    const text = api.readVariable("usehtml") !== 0 ? plainText(message) : message;
    events.dialog({ kind: "input", text, engine: api.id }, callback);
  });
  api.on("menu", (items, select) => {
    resources.prepareList(items);
    const callback = command.suspend((value?: string | number) =>
      select(typeof value === "number" ? value : -1),
    );
    events.dialog(
      {
        kind: "menu",
        items,
        html: api.readVariable("usehtml") !== 0,
      },
      callback,
    );
  });
  api.on("wait", (ms, complete) => scheduler.wait(ms, command.suspend(complete)));
  api.on("timer", (ms) => scheduler.setTimer(ms));
  api.on("view", (path, origin) => {
    resources.prepare(path);
    events.view(path, origin);
  });
  api.on("is_play", (path, respond) => {
    respond(audio.isPlaying(resources.key(path)));
  });
  api.on("play_file", (path, volume, ready) => {
    const key = resources.key(path);
    const source = resources.paths;
    function play(src: string | undefined) {
      if (!current()) return;
      if (resources.paths === source) {
        if (src) {
          void audio.play(key, src, volume).catch((error) => {
            if (current()) events.notify("error", "Could not play audio", String(error));
          });
        } else console.warn(`Audio file not found: ${path}`);
      }
      ready();
    }
    const src = resources.prepare(path);
    if (src instanceof Promise) void src.then(play);
    else play(src);
  });
  api.on("close_file", (path, ready) => {
    const key = resources.key(path);
    if (!path || key) audio.close(key);
    ready();
  });
  api.on("open_game", (path, isNewGame, complete) => {
    const done = command.suspend(complete);
    function reportFailure(message: string) {
      const restoring = !isNewGame && world.saves?.recordLoadWarning(message);
      if (command.active) command.fail(message);
      else if (!restoring)
        events.notify(
          "error",
          isNewGame ? "Could not open game" : "Could not open library",
          message,
        );
    }
    const next = resources.get(path);
    const root = resources.desktopRoot;
    const key = resources.key(path);
    const lookup = next ?? (root && key ? findResource?.(root, key) : undefined);
    if (!lookup) {
      reportFailure(`${isNewGame ? "Game file" : "Library"} not found: ${path}`);
      done();
      return;
    }
    const source = resources.paths;
    const sourceIsCurrent = () => current() && resources.paths === source;
    void Promise.resolve(lookup)
      .then(async (file) => {
        if (!sourceIsCurrent()) return;
        if (!file) {
          reportFailure(`${isNewGame ? "Game file" : "Library"} not found: ${path}`);
          return;
        }
        const data = await readResource(file);
        if (!sourceIsCurrent()) return;
        if (!isNewGame) {
          resources.libraryLoaded();
          return api.openGame(data, false);
        }
        const name = typeof file === "string" ? file.split(/[\\/]/).at(-1)! : file.name;
        return world.open(name, data, typeof file === "string" ? file : undefined, path, source);
      })
      .catch((error) => {
        if (sourceIsCurrent()) reportFailure(`Could not open ${path}: ${String(error)}`);
      })
      .finally(() => {
        if (current()) done();
      });
  });
  function saveRequest(method: "onSave" | "onLoad") {
    return (path: string, done: () => void) => {
      if (!world.saves) {
        done();
        return;
      }
      const resume = command.suspend((failure?: string) => {
        if (!current()) return;
        if (failure) command.fail(failure);
        done();
      });
      void world.saves[method](path, resume);
    };
  }
  api.on("save_game", saveRequest("onSave"));
  api.on("load_save", saveRequest("onLoad"));

  return updateHtml;
}
