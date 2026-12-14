import { useState } from "react";

import type { EnginePreference } from "@/lib/qsp-engine/contracts";

const storageKey = "qspira-engine";

function storedEngine(): EnginePreference {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === "legacy" || value === "modern") return value;
  } catch {
    /* Use automatic selection without storage. */
  }
  return "auto";
}

export function useQspEnginePreference() {
  const [preference, setValue] = useState(storedEngine);

  function setPreference(value: EnginePreference) {
    setValue(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      /* Keep the selection for this session. */
    }
  }

  return { preference, setPreference };
}
