import { useState } from "react";

import { useQspSceneView } from "@/hooks/use-qsp-scene-view";
import type { QspCompatibility } from "@/lib/qsp-compatibility";
import { mergeQspDisplay, type QspDisplaySettings } from "@/lib/qsp-display";
import { QspPanel, type QspListItem } from "@/lib/qsp-engine/contracts";
import type { QspPlayerRuntime } from "@/lib/qsp-player-runtime";

export function useQspScreen(runtime: QspPlayerRuntime, compatibility: QspCompatibility) {
  const [story, setStory] = useState({ text: "", isNew: false });
  const main = story.text;
  const [stats, setStats] = useState("");
  const [actions, setActions] = useState<QspListItem[]>([]);
  const [objects, setObjects] = useState<QspListItem[]>([]);
  const [visible, setVisible] = useState<Record<number, boolean>>({});
  const [display, setDisplay] = useState<QspDisplaySettings>();
  const htmlEnabled = display?.htmlEnabled ?? false;
  const { show, ...sceneView } = useQspSceneView(
    compatibility,
    htmlEnabled && visible[QspPanel.MAIN] !== false ? main : "",
    visible[QspPanel.VIEW] !== false,
    runtime.resolveResource,
  );
  const closeView = sceneView.close;

  return {
    state: {
      main,
      stats,
      actions,
      objects,
      visible,
      htmlEnabled,
      palette: display?.palette,
      disableScroll: display?.disableScroll,
      newDescription: story.isNew,
      sceneView,
      backgroundSrc: display && runtime.resolveResource(display.backgroundPath),
    },
    events: {
      main(text: string, isNew = false) {
        setStory({ text, isNew });
      },
      stats: setStats,
      actions: setActions,
      objects: setObjects,
      view: show,
      panel(panel: number, shown: boolean) {
        setVisible((value) => ({ ...value, [panel]: shown }));
      },
      display(next: QspDisplaySettings) {
        setDisplay((previous) => mergeQspDisplay(previous, next));
      },
    },
    reset() {
      setStory({ text: "", isNew: false });
      setStats("");
      setActions([]);
      setObjects([]);
      setVisible({});
      setDisplay(undefined);
      closeView();
    },
  };
}
