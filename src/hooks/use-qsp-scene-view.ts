import { useMemo, useState } from "react";

import type { QspCompatibility } from "@/lib/qsp-compatibility";
import type { QspViewOrigin } from "@/lib/qsp-engine/contracts";
import { parseQspMarkup } from "@/lib/qsp-markup";

export type QspInlineImage = { heading: HTMLTableCellElement; src: string };

export function useQspSceneView(
  compatibility: QspCompatibility,
  storyHtml: string,
  visible: boolean,
  resolveResource: (path: string) => string | undefined,
) {
  const [view, setView] = useState<{ path: string; allowPreview: boolean }>();
  const hasView = Boolean(view);
  const heading = useMemo(
    () =>
      hasView && storyHtml
        ? compatibility.portraitHeading?.(parseQspMarkup(storyHtml).body)
        : undefined,
    [hasView, storyHtml, compatibility],
  );
  // A VIEW assigned to the heading stays inline, even if its image arrives after navigation.
  if (heading && view?.allowPreview) setView({ ...view, allowPreview: false });
  const src = visible && view ? resolveResource(view.path) : undefined;
  const inlineImage = useMemo<QspInlineImage | undefined>(
    () => (heading && src ? { heading, src } : undefined),
    [heading, src],
  );
  return {
    inlineImage,
    previewSrc: view?.allowPreview && !heading ? src : undefined,
    show(path: string, origin: QspViewOrigin) {
      setView(path ? { path, allowPreview: origin === "script" } : undefined);
    },
    close() {
      setView(undefined);
    },
  };
}
