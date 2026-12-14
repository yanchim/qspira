import { useQspCommands } from "@/hooks/use-qsp-commands";
import { useQspEnginePreference } from "@/hooks/use-qsp-engine-preference";
import { useQspGameSelection } from "@/hooks/use-qsp-game-selection";
import { useQspPrompts } from "@/hooks/use-qsp-prompts";
import { useQspScreen } from "@/hooks/use-qsp-screen";
import { useQspSession } from "@/hooks/use-qsp-session";
import { desktop } from "@/lib/desktop";
import { notify } from "@/lib/notifications";
import { qspCompatibility } from "@/lib/qsp-compatibility";
import { qspModPicker } from "@/lib/qsp-mod-picker";
import type { QspGameSource } from "@/lib/qsp-player-runtime";

export function useQspPlayer(gameAudioMuted: boolean) {
  const engine = useQspEnginePreference();
  const {
    runtime,
    state: session,
    resourcePaths,
    lifecycle,
    replaceResources,
  } = useQspSession(gameAudioMuted);
  const compatibility = qspCompatibility(session.fileName, resourcePaths);
  const {
    state: screen,
    events: screenEvents,
    reset: resetScreen,
  } = useQspScreen(runtime, compatibility);
  const {
    controls,
    events: commandEvents,
    reset: resetCommands,
  } = useQspCommands(runtime, compatibility);
  const prompts = useQspPrompts();
  const selection = useQspGameSelection({
    canFindGame: session.phase === "idle" || session.phase === "error",
    open: openGame,
    replaceResources,
    getSaveSession: () => runtime.world?.saves,
  });
  const { dialog, resolveDialog, saveManagers, openSaveManager, closeSaveManager } = prompts;
  const blocked = Boolean(dialog || saveManagers.length || selection.pendingSelection);

  function openGame(game: QspGameSource) {
    return runtime.open(game, engine.preference, {
      ...lifecycle({
        resetView() {
          resetCommands();
          resetScreen();
        },
        clearPrompts: prompts.clearPrompts,
        clearSaveManagers: prompts.clearSaveManagers,
      }),
      ...screenEvents,
      ...commandEvents,
      dialog: prompts.showDialog,
      showManager: openSaveManager,
      notify,
    });
  }

  async function executeMessageLink(code: string) {
    const { api, world } = runtime;
    const saves = world?.saves;
    if (!api || dialog?.kind !== "message" || !resolveDialog(dialog.id)) return;
    await api.whenIdle();
    if (runtime.api === api && runtime.world?.saves === saves) controls.execute(code);
  }

  return {
    session,
    engine,
    screen: {
      ...screen,
      compatibility,
      resourcePaths,
      resolveResource: runtime.resolveResource,
    },
    commands: {
      ...controls,
      canChooseAction: session.gameReady && !session.busy && !blocked,
    },
    selection,
    prompts: {
      blocked,
      dialog,
      resolveDialog,
      executeMessageLink,
      modPicker: qspModPicker(dialog, compatibility, runtime.resources, desktop?.pickQspLibrary),
      saveManagers,
      openSaveManager,
      closeSaveManager,
    },
  };
}

export type QspPlayer = ReturnType<typeof useQspPlayer>;
