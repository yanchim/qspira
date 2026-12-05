import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { desktop, type DesktopFolder } from "@/lib/desktop";
import { LatestRequest } from "@/lib/latest-request";
import { notify } from "@/lib/notifications";
import { QspAudio } from "@/lib/qsp-audio";
import { QspCommandFeedback } from "@/lib/qsp-command-feedback";
import { qspCompatibility } from "@/lib/qsp-compatibility";
import type { QspDialogRequest } from "@/lib/qsp-dialog";
import { bindQspEvents } from "@/lib/qsp-engine-events";
import type { EnginePreference, QspEngine, QspListItem } from "@/lib/qsp-engine/contracts";
import { loadQspEngine } from "@/lib/qsp-engine/load";
import { selectEngine } from "@/lib/qsp-engine/selection";
import type { QspPalette } from "@/lib/qsp-palette";
import { QspResources, type ResourceEntries, type ResourceFile } from "@/lib/qsp-resources";
import type { QspSaveSession, SaveMode } from "@/lib/qsp-save-session";
import { QspScheduler } from "@/lib/qsp-scheduler";
import { formatQspError, restartQspGame } from "@/lib/qsp-startup";
import { QspWorldSession } from "@/lib/qsp-world-session";

type GameFile = File | { name: string; path: string };
type SaveManagerRequest = { id: number; mode: SaveMode; onClose?: () => void };

function* folderEntries(folder: DesktopFolder): ResourceEntries {
  const prefix = folder.root.endsWith("/") ? folder.root : `${folder.root}/`;
  for (const path of folder.resources) yield [path, prefix + path];
}

function readResource(file: ResourceFile) {
  if (typeof file !== "string") return file.arrayBuffer();
  if (!desktop) return Promise.reject(new Error("Desktop file access is unavailable."));
  return desktop.readFile(file);
}

function storedEngine(): EnginePreference {
  try {
    const value = localStorage.getItem("qspira-engine");
    if (value === "legacy" || value === "modern") return value;
  } catch {
    /* Use automatic selection without storage. */
  }
  return "auto";
}

export function useQspPlayer(gameAudioMuted: boolean) {
  const [enginePreference, setEnginePreferenceState] = useState<EnginePreference>(storedEngine);
  const [engineVersion, setEngineVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRevisionRef = useRef(0);
  function setEnginePreference(value: EnginePreference) {
    setEnginePreferenceState(value);
    try {
      localStorage.setItem("qspira-engine", value);
    } catch {
      /* Keep the current selection. */
    }
  }
  const engineRef = useRef<QspEngine | null>(null);
  const commandRef = useRef<QspCommandFeedback | null>(null);
  const consoleSelectedRef = useRef(false);
  const schedulerRef = useRef<QspScheduler | null>(null);
  const generationRef = useRef(0);
  const worldRef = useRef<QspWorldSession | null>(null);
  const [saveSession, setSaveSession] = useState<QspSaveSession | null>(null);
  const [saveManagers, setSaveManagers] = useState<SaveManagerRequest[]>([]);
  const saveSequenceRef = useRef(0);
  function openSaveManager(mode: SaveMode, onClose?: () => void) {
    const request = { id: ++saveSequenceRef.current, mode, onClose };
    setSaveManagers((stack) => [...stack, request]);
  }
  function closeSaveManager(request: SaveManagerRequest) {
    setSaveManagers((stack) => stack.filter(({ id }) => id !== request.id));
    request.onClose?.();
  }
  const resourcesPickerRef = useRef<HTMLInputElement>(null);
  const [resources, setResources] = useState(() => new QspResources());
  const selectionRef = useRef(new LatestRequest());
  const openingRef = useRef(new LatestRequest());
  const viewPathRef = useRef("");
  const audioRef = useRef(new QspAudio());
  const dialogCallbackRef = useRef<((value?: string | number) => void) | null>(null);
  const dialogSequenceRef = useRef(0);
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState("Choose a .qsp game file to begin.");
  const [main, setMain] = useState("");
  const [stats, setStats] = useState("");
  const [actions, setActions] = useState<QspListItem[]>([]);
  const [objects, setObjects] = useState<QspListItem[]>([]);
  const [palette, setPalette] = useState<QspPalette>();
  const [htmlEnabled, setHtmlEnabled] = useState(false);
  const [manualSaveDisabled, setManualSaveDisabled] = useState(false);
  const [backgroundPath, setBackgroundPath] = useState("");
  const [visible, setVisible] = useState<Record<number, boolean>>({});
  const [userInput, setUserInput] = useState("");
  const [resourcePaths, setResourcePaths] = useState(() => resources.paths);
  const compatibility = qspCompatibility(fileName, resourcePaths);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const gameReady = phase === "ready";
  const [viewSrc, setViewSrc] = useState<string | undefined>();
  const [dialog, setDialog] = useState<QspDialogRequest | null>(null);
  const [pendingGame, setPendingGame] = useState<File | null>(null);

  useLayoutEffect(() => {
    audioRef.current.setMuted(gameAudioMuted);
  }, [gameAudioMuted]);

  useEffect(() => {
    const api = engineRef.current;
    if (!api) return;
    let current = true;
    void api.whenIdle().then(() => {
      if (current && engineRef.current === api) setPalette(compatibility.readPalette(api));
    });
    return () => {
      current = false;
    };
  }, [compatibility]);

  function resolveDialog(value?: string | number) {
    const callback = dialogCallbackRef.current;
    dialogCallbackRef.current = null;
    setDialog(null);
    callback?.(value);
  }

  function disposeEngine() {
    commandRef.current?.dispose();
    commandRef.current = null;
    consoleSelectedRef.current = false;
    schedulerRef.current?.dispose();
    schedulerRef.current = null;
    worldRef.current?.dispose();
    worldRef.current = null;
    dialogCallbackRef.current = null;
    audioRef.current.close();
    const engine = engineRef.current;
    engineRef.current = null;
    engine?.dispose();
  }

  const resolveResource = resources.resolve;

  function replaceResources(entries: ResourceEntries, desktopRoot?: string) {
    audioRef.current.close();
    resources.replace(entries, desktopRoot);
    setResourcePaths(resources.paths);
    setViewSrc(resolveResource(viewPathRef.current));
    setStatus("Resources loaded.");
  }

  async function pickNativeQspFile() {
    if (!desktop) return;
    const current = selectionRef.current.start();
    try {
      const game = await desktop.pickQspFile();
      if (!current() || !game) return;
      await openGame(game, folderEntries(game.folder), game.folder.root);
    } catch (error) {
      if (current()) setStatus(`Could not open game: ${String(error)}`);
    }
  }

  async function pickNativeResources() {
    if (!desktop) return;
    const selected = selectionRef.current.start();
    const saves = worldRef.current?.saves;
    const current = () => selected() && worldRef.current?.saves === saves;
    try {
      const folder = await desktop.pickResourceFolder();
      if (current() && folder) replaceResources(folderEntries(folder), folder.root);
    } catch (error) {
      if (current()) setStatus(`Could not open resource folder: ${String(error)}`);
    }
  }

  function chooseStoryFolder(files: FileList) {
    const findGame = !pendingGame && !fileName;
    const games: File[] = [];
    const entries = Array.from(files, (file): [string, File] => {
      const relative = file.webkitRelativePath || file.name;
      const path = relative.slice(relative.indexOf("/") + 1);
      if (findGame && !path.includes("/") && /\.qsp$/i.test(file.name)) games.push(file);
      return [path, file];
    });
    const game = pendingGame ?? (games.length === 1 ? games[0] : undefined);
    if (game) return openGame(game, entries);
    replaceResources(entries);
    if (!fileName && games.length > 1)
      setStatus("Multiple .qsp files found. Use Open to select one.");
    else if (!fileName) setStatus("No .qsp file found in this folder. Choose a game file.");
  }

  useEffect(
    () => () => {
      generationRef.current += 1;
      selectionRef.current.cancel();
      openingRef.current.cancel();
      disposeEngine();
    },
    [],
  );

  const runOperation = useCallback((action: (api: QspEngine) => Promise<void>) => {
    const api = engineRef.current;
    const generation = generationRef.current;
    if (!api || api.busy) return;
    void action(api).catch((error: unknown) => {
      if (generation === generationRef.current)
        setStatus(`Could not run command: ${String(error)}`);
    });
  }, []);
  const execute = useCallback(
    (code: string) => {
      runOperation((api) => api.execCode(code));
    },
    [runOperation],
  );

  async function executeMessageLink(code: string) {
    const api = engineRef.current;
    const saves = worldRef.current?.saves;
    if (!api || dialog?.kind !== "message") return;
    resolveDialog();
    await api.whenIdle();
    if (engineRef.current === api && worldRef.current?.saves === saves) execute(code);
  }

  function resetWorldView() {
    inputRevisionRef.current++;
    consoleSelectedRef.current = false;
    setMain("");
    setStats("");
    setActions([]);
    setObjects([]);
    setUserInput("");
    setVisible({});
    setHtmlEnabled(false);
    setManualSaveDisabled(false);
    setBackgroundPath("");
    setPalette(undefined);
    viewPathRef.current = "";
    setViewSrc(undefined);
  }

  async function openGame(file: GameFile, entries: ResourceEntries, desktopRoot?: string) {
    setPendingGame(null);
    if (!file.name.toLowerCase().endsWith(".qsp")) {
      setStatus("Choose a .qsp game file.");
      return;
    }
    const selected = openingRef.current.start();
    const nextResources = new QspResources();
    nextResources.replace(entries, desktopRoot);
    const selectedEngine = selectEngine(enginePreference, file.name, nextResources.paths);
    setStatus(`Loading ${file.name}…`);
    if (!engineRef.current) {
      setPhase("loading");
      setFileName(file.name);
    }

    let candidate: QspEngine | undefined;
    let installed = false;
    const current = () => candidate !== undefined && engineRef.current === candidate;
    try {
      const game = await readResource(file instanceof File ? file : file.path).catch((error) => {
        throw new Error(`Could not read ${file.name}: ${String(error)}`, { cause: error });
      });
      if (!selected()) return;
      const api = await loadQspEngine(
        selectedEngine,
        (value) => {
          if (!current()) return;
          setBusy(value);
          if (!value) {
            setManualSaveDisabled(api.readVariable("nosave") !== 0);
            const path = api.readVariable("$backimage");
            nextResources.prepare(path);
            setBackgroundPath(path);
          }
        },
        (error) => {
          if (!current()) return;
          generationRef.current++;
          disposeEngine();
          setResourcePaths(nextResources.paths);
          setBusy(false);
          setSaveSession(null);
          setSaveManagers([]);
          setDialog(null);
          setPhase("error");
          const detail = `${error.message}. Reopen the game and load a save.`;
          console.error("QSP engine stopped", error);
          setStatus(`Game engine stopped: ${detail}`);
          notify("error", "Game engine stopped", detail);
        },
      ).catch((error) => {
        throw new Error(`Could not initialize the QSP engine: ${String(error)}`, { cause: error });
      });
      candidate = api;
      if (!selected()) return;
      const world = new QspWorldSession(
        api,
        {
          status: setStatus,
          notify,
          showManager: openSaveManager,
          opened(name, saves) {
            if (!current()) return;
            audioRef.current.close();
            resetWorldView();
            setResourcePaths(nextResources.paths);
            setFileName(name);
            setSaveManagers([]);
            setSaveSession(saves);
          },
        },
        nextResources,
      );

      // Validate in the new instance before releasing a playable world or its resource handles.
      await world.open(file.name, game);
      if (!selected()) return;
      generationRef.current++;
      disposeEngine();
      installed = true;
      engineRef.current = api;
      worldRef.current = world;
      setBusy(false);
      setPhase("loading");
      setDialog(null);
      setSaveManagers([]);
      setResources(nextResources);
      setResourcePaths(nextResources.paths);
      setFileName(world.name);
      setSaveSession(world.saves ?? null);
      resetWorldView();
      const scheduler = new QspScheduler(() => {
        if (!api.busy)
          void api.execCounter().catch((error: unknown) => {
            if (current()) setStatus(`Could not run timer: ${String(error)}`);
          });
      });
      schedulerRef.current = scheduler;
      const command = new QspCommandFeedback((success, message) => {
        setStatus(success ? "Command executed." : (message ?? "Command failed."));
        notify(
          success ? "success" : "error",
          success ? "Command executed" : "Command failed",
          message,
        );
      });
      commandRef.current = command;
      setEngineVersion(api.version());

      const updateHtml = bindQspEvents({
        api,
        audio: audioRef.current,
        command,
        scheduler,
        world,
        current,
        readResource,
        findResource: desktop?.findResource,
        events: {
          main: setMain,
          stats: setStats,
          actions: setActions,
          objects: setObjects,
          input: setUserInput,
          status: setStatus,
          panel: (panel, shown) => setVisible((value) => ({ ...value, [panel]: shown })),
          html: (enabled) => {
            setHtmlEnabled(enabled);
            setPalette(qspCompatibility(world.name, nextResources.paths).readPalette(api));
          },
          dialog: (request, callback) => {
            dialogCallbackRef.current = callback;
            setDialog({ ...request, id: ++dialogSequenceRef.current });
          },
          consumeConsole: () => {
            const selected = consoleSelectedRef.current;
            consoleSelectedRef.current = false;
            return selected;
          },
          view: (path) => {
            viewPathRef.current = path;
            setViewSrc(nextResources.resolve(path));
          },
        },
      });

      const startupError = await restartQspGame(api);
      if (!current()) return;
      updateHtml();
      setPhase("ready");
      setStatus(startupError ? formatQspError(startupError) : "Game started.");
    } catch (error) {
      if (installed ? !current() : !selected()) return;
      if (installed) {
        generationRef.current++;
        disposeEngine();
        setResourcePaths(nextResources.paths);
        setSaveSession(null);
        setDialog(null);
        setSaveManagers([]);
        setBusy(false);
      }
      if (!engineRef.current) {
        setFileName(file.name);
        setEngineVersion("");
        setPhase("error");
      }
      setStatus(`Could not load ${file.name}: ${String(error)}`);
    } finally {
      if (!installed) {
        nextResources.clear();
        candidate?.dispose();
      }
    }
  }

  const chooseAction = useCallback((index: number) => {
    const api = engineRef.current;
    if (!api || api.busy) return;
    const generation = generationRef.current;
    void (async () => {
      await api.selectAction(index);
      if (generation === generationRef.current) await api.execSelectedAction();
    })().catch((error: unknown) => {
      if (generation === generationRef.current)
        setStatus(`Could not select action: ${String(error)}`);
    });
  }, []);

  function selectObject(index: number, label: string) {
    if (engineRef.current?.busy) return;
    consoleSelectedRef.current = compatibility.isConsoleObject(label);
    const isConsole = consoleSelectedRef.current;
    const generation = generationRef.current;
    runOperation(async (api) => {
      if (isConsole) await api.execCode("unselect");
      if (generation === generationRef.current) await api.selectObject(index);
    });
  }
  function submitInput() {
    runOperation(async (api) => {
      await api.updateUserInput(userInput);
      const location = api.readVariable("$usercom");
      if (location && engineRef.current === api) await api.execLoc(location);
    });
  }
  function updateInput(value: string) {
    setUserInput(value);
    const revision = ++inputRevisionRef.current;
    const api = engineRef.current;
    if (!api) return;
    void api
      .whenIdle()
      .then(() => {
        if (engineRef.current === api && revision === inputRevisionRef.current)
          return api.updateUserInput(value);
      })
      .catch((error: unknown) => {
        if (engineRef.current === api) setStatus(`Could not update input: ${String(error)}`);
      });
  }

  return {
    enginePreference,
    setEnginePreference,
    busy,
    compatibility,
    fileName,
    engineVersion,
    status,
    main,
    stats,
    actions,
    objects,
    palette,
    htmlEnabled,
    manualSaveDisabled,
    backgroundSrc: resolveResource(backgroundPath),
    visible,
    userInput,
    resourcePaths,
    gameReady,
    phase,
    viewSrc,
    dialog,
    pendingGame,
    saveSession,
    saveManagers,
    resourcesPickerRef,
    resolveResource,
    resolveDialog,
    pickNativeQspFile,
    pickNativeResources,
    chooseStoryFolder,
    execute,
    executeMessageLink,
    chooseAction,
    canChooseAction: gameReady && !busy && !dialog && !saveManagers.length && !pendingGame,
    openSaveManager,
    closeSaveManager,
    setPendingGame,
    setStatus,
    selectObject,
    submitInput,
    updateInput,
  };
}
