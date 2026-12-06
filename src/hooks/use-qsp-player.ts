import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useQspGameSelection } from "@/hooks/use-qsp-game-selection";
import { useQspPrompts } from "@/hooks/use-qsp-prompts";
import { useQspScreen } from "@/hooks/use-qsp-screen";
import { desktop } from "@/lib/desktop";
import { notify } from "@/lib/notifications";
import { qspCompatibility } from "@/lib/qsp-compatibility";
import type { QspModPicker } from "@/lib/qsp-dialog";
import type { EnginePreference, QspEngine } from "@/lib/qsp-engine/contracts";
import { readResource } from "@/lib/qsp-game-files";
import { QspPlayerRuntime, type QspGameSource } from "@/lib/qsp-player-runtime";
import type { ResourceFolder } from "@/lib/qsp-resources";
import type { QspSaveSession } from "@/lib/qsp-save-session";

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
  const [runtime] = useState(
    () => new QspPlayerRuntime((file) => readResource(desktop, file), desktop?.findResource),
  );
  const [enginePreference, setEnginePreferenceState] = useState<EnginePreference>(storedEngine);
  const [engineVersion, setEngineVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRevision = useRef(0);
  const consoleSelected = useRef(false);
  const [saveSession, setSaveSession] = useState<QspSaveSession | null>(null);
  const {
    dialog,
    showDialog,
    resolveDialog,
    saveManagers,
    openSaveManager,
    closeSaveManager,
    clearSaveManagers,
    clearPrompts,
  } = useQspPrompts();
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState("Choose a .qsp game file to begin.");
  const [manualSaveDisabled, setManualSaveDisabled] = useState(false);
  const [userInput, setUserInput] = useState("");
  const [resourcePaths, setResourcePaths] = useState(() => runtime.resources.paths);
  const compatibility = qspCompatibility(fileName, resourcePaths);
  const {
    state: screen,
    events: screenEvents,
    reset: resetScreen,
    setBackgroundPath,
  } = useQspScreen(runtime, compatibility);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const gameReady = phase === "ready";
  const selection = useQspGameSelection({
    canFindGame: phase === "idle" || phase === "error",
    open: openGame,
    replaceResources,
    getSaveSession: () => runtime.world?.saves,
    setStatus,
  });
  useLayoutEffect(() => runtime.setMuted(gameAudioMuted), [runtime, gameAudioMuted]);
  useEffect(() => () => runtime.dispose(), [runtime]);

  function setEnginePreference(value: EnginePreference) {
    setEnginePreferenceState(value);
    try {
      localStorage.setItem("qspira-engine", value);
    } catch {
      /* Keep the current selection. */
    }
  }

  function currentModPicker(): QspModPicker | undefined {
    if (dialog?.kind !== "input") return;
    const directory = compatibility.modDirectory?.(dialog.text);
    if (!directory) return;

    const resources = runtime.resources;
    const root = resources.desktopRoot;
    const select = desktop?.pickQspLibrary;
    if (select && root) {
      const key = resources.key(directory);
      return { browse: () => select(root, key) };
    }
    return {
      directory,
      names: resources
        .fileNamesIn(directory)
        .filter((name) => /.+\.qsp$/i.test(name))
        .toSorted(),
    };
  }

  function replaceResources(folder: ResourceFolder) {
    runtime.replaceResources(folder);
    setResourcePaths(runtime.resources.paths);
    setStatus("Resources loaded.");
  }

  function resetWorldView() {
    inputRevision.current++;
    consoleSelected.current = false;
    setUserInput("");
    setManualSaveDisabled(false);
    resetScreen();
  }

  function clearSession() {
    clearPrompts();
    setResourcePaths(runtime.resources.paths);
    setSaveSession(null);
    setBusy(false);
  }

  function openGame(game: QspGameSource) {
    return runtime.open(game, enginePreference, {
      ...screenEvents,
      status: setStatus,
      resourcesChanged: setResourcePaths,
      notify,
      showManager: openSaveManager,
      opening(name, replacing) {
        setStatus(`Loading ${name}…`);
        if (!replacing) {
          setPhase("loading");
          setFileName(name);
        }
      },
      installed(world, version) {
        setBusy(false);
        setPhase("loading");
        clearPrompts();
        resetWorldView();
        setResourcePaths(world.resources.paths);
        setFileName(world.name);
        setSaveSession(world.saves ?? null);
        setEngineVersion(version);
      },
      opened(world) {
        resetWorldView();
        setResourcePaths(world.resources.paths);
        setFileName(world.name);
        clearSaveManagers();
        setSaveSession(world.saves ?? null);
      },
      ready(message) {
        setPhase("ready");
        setStatus(message);
      },
      failed(name, error, retained) {
        if (!retained) {
          clearSession();
          setFileName(name);
          setEngineVersion("");
          setPhase("error");
        }
        setStatus(`Could not load ${name}: ${String(error)}`);
      },
      stopped(error) {
        clearSession();
        setPhase("error");
        const detail = `${error.message}. Reopen the game and load a save.`;
        console.error("QSP engine stopped", error);
        setStatus(`Game engine stopped: ${detail}`);
        notify("error", "Game engine stopped", detail);
      },
      busy(value, game) {
        setBusy(value);
        if (game) {
          setManualSaveDisabled(game.manualSaveDisabled);
          setBackgroundPath(game.backgroundPath);
        }
      },
      input(text) {
        inputRevision.current++;
        setUserInput(text);
      },
      dialog: showDialog,
      consumeConsole() {
        const selected = consoleSelected.current;
        consoleSelected.current = false;
        return selected;
      },
    });
  }

  const runOperation = useCallback(
    (action: (api: QspEngine) => Promise<void>) => {
      const api = runtime.api;
      if (!api || api.busy) return;
      void action(api).catch((error: unknown) => {
        if (runtime.api === api) setStatus(`Could not run command: ${String(error)}`);
      });
    },
    [runtime],
  );

  const execute = useCallback(
    (code: string) => {
      runOperation((api) => api.execCode(code));
    },
    [runOperation],
  );

  async function executeMessageLink(code: string) {
    const { api, world } = runtime;
    const saves = world?.saves;
    if (!api || dialog?.kind !== "message" || !resolveDialog(dialog.id)) return;
    await api.whenIdle();
    if (runtime.api === api && runtime.world?.saves === saves) execute(code);
  }

  const chooseAction = useCallback(
    (index: number) => {
      const api = runtime.api;
      if (!api || api.busy) return;
      void (async () => {
        await api.selectAction(index);
        if (runtime.api === api) await api.execSelectedAction();
      })().catch((error: unknown) => {
        if (runtime.api === api) setStatus(`Could not select action: ${String(error)}`);
      });
    },
    [runtime],
  );

  function selectObject(index: number, label: string) {
    if (runtime.api?.busy) return;
    const isConsole = compatibility.isConsoleObject(label);
    consoleSelected.current = isConsole;
    runOperation(async (api) => {
      if (isConsole) await api.execCode("unselect");
      if (runtime.api === api) await api.selectObject(index);
    });
  }

  function submitInput() {
    runOperation((api) => api.submitInput(userInput));
  }

  async function updateInput(value: string) {
    setUserInput(value);
    const revision = ++inputRevision.current;
    const api = runtime.api;
    if (!api) return;
    try {
      while (api.busy) {
        await api.whenIdle();
        if (runtime.api !== api || revision !== inputRevision.current) return;
      }
      await api.setInputText(value);
    } catch (error) {
      if (runtime.api === api) setStatus(`Could not update input: ${String(error)}`);
    }
  }

  return {
    ...selection,
    enginePreference,
    setEnginePreference,
    busy,
    compatibility,
    fileName,
    engineVersion,
    status:
      selection.pendingSelection?.kind === "resources"
        ? `Select the resource folder for ${selection.pendingSelection.game.name}.`
        : status,
    ...screen,
    manualSaveDisabled,
    userInput,
    resourcePaths,
    gameReady,
    phase,
    closeView: screen.sceneView.close,
    modPicker: currentModPicker(),
    dialog,
    saveSession,
    saveManagers,
    resolveResource: runtime.resolveResource,
    resolveDialog,
    execute,
    executeMessageLink,
    chooseAction,
    canChooseAction:
      gameReady && !busy && !dialog && !saveManagers.length && !selection.pendingSelection,
    openSaveManager,
    closeSaveManager,
    selectObject,
    submitInput,
    updateInput,
  };
}
