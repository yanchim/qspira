import { useCallback, useEffect, useState } from "react";

import { useQspSceneView } from "@/hooks/use-qsp-scene-view";
import { qspCompatibility, type QspCompatibility } from "@/lib/qsp-compatibility";
import { QspPanel, type QspListItem } from "@/lib/qsp-engine/contracts";
import { sameQspPalette, type QspPalette } from "@/lib/qsp-palette";
import type { QspPlayerRuntime } from "@/lib/qsp-player-runtime";

export function useQspScreen(runtime: QspPlayerRuntime, compatibility: QspCompatibility) {
  const [main, setMain] = useState("");
  const [stats, setStats] = useState("");
  const [actions, setActions] = useState<QspListItem[]>([]);
  const [objects, setObjects] = useState<QspListItem[]>([]);
  const [visible, setVisible] = useState<Record<number, boolean>>({});
  const [htmlEnabled, setHtmlEnabled] = useState(false);
  const [backgroundPath, setBackgroundPath] = useState("");
  const [palette, setPalette] = useState<QspPalette>();
  const sceneView = useQspSceneView(
    compatibility,
    htmlEnabled && visible[QspPanel.MAIN] !== false ? main : "",
    visible[QspPanel.VIEW] !== false,
    runtime.resolveResource,
  );
  const closeView = sceneView.close;
  const applyPalette = useCallback((next: QspPalette) => {
    setPalette((previous) => (sameQspPalette(previous, next) ? previous : next));
  }, []);

  useEffect(() => {
    const api = runtime.api;
    if (!api) return;
    let current = true;
    void api.whenIdle().then(() => {
      if (current && runtime.api === api) applyPalette(compatibility.readPalette(api));
    });
    return () => {
      current = false;
    };
  }, [runtime, compatibility, applyPalette]);

  return {
    state: {
      main,
      stats,
      actions,
      objects,
      visible,
      htmlEnabled,
      palette,
      sceneView,
      backgroundSrc: runtime.resolveResource(backgroundPath),
    },
    events: {
      main: setMain,
      stats: setStats,
      actions: setActions,
      objects: setObjects,
      view: sceneView.show,
      panel(panel: number, shown: boolean) {
        setVisible((value) => ({ ...value, [panel]: shown }));
      },
      html(enabled: boolean) {
        setHtmlEnabled(enabled);
        const { api, world } = runtime;
        if (api && world)
          applyPalette(qspCompatibility(world.name, world.resources.paths).readPalette(api));
      },
    },
    setBackgroundPath,
    reset() {
      setMain("");
      setStats("");
      setActions([]);
      setObjects([]);
      setVisible({});
      setHtmlEnabled(false);
      setBackgroundPath("");
      setPalette(undefined);
      closeView();
    },
  };
}
