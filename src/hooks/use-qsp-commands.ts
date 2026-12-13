import { useCallback, useRef, useState } from "react";

import { notify } from "@/lib/notifications";
import type { QspCompatibility } from "@/lib/qsp-compatibility";
import type { QspEngine } from "@/lib/qsp-engine/contracts";
import type { QspPlayerRuntime } from "@/lib/qsp-player-runtime";

export function useQspCommands(runtime: QspPlayerRuntime, compatibility: QspCompatibility) {
  const inputRevision = useRef(0);
  const consoleSelected = useRef(false);
  const [userInput, setUserInput] = useState("");

  const runOperation = useCallback(
    (action: (api: QspEngine) => Promise<void>, message = "Could not run command") => {
      const api = runtime.api;
      if (!api || api.busy) return;
      void action(api).catch((error: unknown) => {
        if (runtime.api === api) notify("error", message, String(error));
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

  const chooseAction = useCallback(
    (index: number) => {
      runOperation(async (api) => {
        await api.selectAction(index);
        if (runtime.api === api) await api.execSelectedAction();
      }, "Could not select action");
    },
    [runOperation, runtime],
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
      if (runtime.api === api) notify("error", "Could not update input", String(error));
    }
  }

  return {
    controls: { execute, chooseAction, selectObject, submitInput, updateInput, userInput },
    events: {
      input(text: string) {
        inputRevision.current++;
        setUserInput(text);
      },
      consumeConsole() {
        const selected = consoleSelected.current;
        consoleSelected.current = false;
        return selected;
      },
    },
    reset() {
      inputRevision.current++;
      consoleSelected.current = false;
      setUserInput("");
    },
  };
}
