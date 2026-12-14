import { useEffect, useLayoutEffect, useState } from "react";

import { desktop } from "@/lib/desktop";
import { notify } from "@/lib/notifications";
import { readResource } from "@/lib/qsp-game-files";
import { QspPlayerRuntime, type QspRuntimeEvents } from "@/lib/qsp-player-runtime";
import type { ResourceFolder } from "@/lib/qsp-resources";
import type { QspSaveSession } from "@/lib/qsp-save-session";
import type { QspWorldSession } from "@/lib/qsp-world-session";

type Phase = "idle" | "loading" | "ready" | "error";
type SessionEffects = {
  resetView: () => void;
  clearPrompts: () => void;
  clearSaveManagers: () => void;
};

export function useQspSession(gameAudioMuted: boolean) {
  const [runtime] = useState(
    () => new QspPlayerRuntime((file) => readResource(desktop, file), desktop?.findResource),
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileName, setFileName] = useState("");
  const [engineVersion, setEngineVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [manualSaveDisabled, setManualSaveDisabled] = useState(false);
  const [saveSession, setSaveSession] = useState<QspSaveSession | null>(null);
  const [resourcePaths, setResourcePaths] = useState(() => runtime.resources.paths);

  useLayoutEffect(() => runtime.setMuted(gameAudioMuted), [runtime, gameAudioMuted]);
  useEffect(() => () => runtime.dispose(), [runtime]);

  function replaceResources(folder: ResourceFolder) {
    runtime.replaceResources(folder);
    setResourcePaths(runtime.resources.paths);
  }

  function lifecycle({ resetView, clearPrompts, clearSaveManagers }: SessionEffects) {
    function enterWorld(world: QspWorldSession) {
      resetView();
      setManualSaveDisabled(false);
      setResourcePaths(world.resources.paths);
      setFileName(world.name);
      setSaveSession(world.saves ?? null);
    }

    function endSession() {
      clearPrompts();
      setResourcePaths(runtime.resources.paths);
      setSaveSession(null);
      setBusy(false);
      setPhase("error");
    }

    return {
      resourcesChanged: setResourcePaths,
      opening(name, replacing) {
        if (!replacing) {
          setPhase("loading");
          setFileName(name);
        }
      },
      installed(world, version) {
        setBusy(false);
        setPhase("loading");
        clearPrompts();
        enterWorld(world);
        setEngineVersion(version);
      },
      opened(world) {
        // An in-game file change keeps the current engine and pending dialog.
        enterWorld(world);
        clearSaveManagers();
      },
      ready() {
        setPhase("ready");
      },
      failed(name, error, retained) {
        if (!retained) {
          endSession();
          setFileName(name);
          setEngineVersion("");
        }
        notify("error", `Could not open ${name}`, String(error));
      },
      stopped(error) {
        endSession();
        console.error("QSP engine stopped", error);
        notify(
          "error",
          "Game engine stopped",
          `${error.message}. Reopen the game and load a save.`,
        );
      },
      busy(value, disabled) {
        setBusy(value);
        if (disabled !== undefined) setManualSaveDisabled(disabled);
      },
    } satisfies Partial<QspRuntimeEvents>;
  }

  return {
    runtime,
    lifecycle,
    replaceResources,
    resourcePaths,
    state: {
      phase,
      gameReady: phase === "ready",
      fileName,
      engineVersion,
      busy,
      manualSaveDisabled,
      saveSession,
    },
  };
}
