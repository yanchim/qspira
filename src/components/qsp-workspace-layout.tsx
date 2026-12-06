import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { QspInfoSidebar } from "@/components/qsp-info-sidebar";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";

const desktopQuery = "(min-width: 1024px)";
const storageKey = "qspira-panel-widths";
const defaultWidths = { info: 256, controls: 288 };

function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function desktopSnapshot() {
  return window.matchMedia(desktopQuery).matches;
}

function storedWidths(): typeof defaultWidths {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) || "null");
    const valid = (size: unknown): size is number =>
      typeof size === "number" && Number.isFinite(size) && size > 0;
    const infoWidth = value?.info ?? value?.character;
    return {
      info: valid(infoWidth) ? infoWidth : defaultWidths.info,
      controls: valid(value?.controls) ? value.controls : defaultWidths.controls,
    };
  } catch {
    return defaultWidths;
  }
}

export function QspWorkspaceLayout({
  info,
  story,
  controls,
}: {
  info: ReactNode;
  story: ReactNode;
  controls: ReactNode;
}) {
  const isDesktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => false);
  const groupRef = useRef<HTMLDivElement>(null);
  const [widths, setWidths] = useState(storedWidths);

  const [infoCollapsed, setInfoCollapsed] = useState(false);

  if (!isDesktop) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {info && <QspInfoSidebar compact>{info}</QspInfoSidebar>}
        {story}
        {controls}
      </div>
    );
  }

  return (
    <ResizablePanelGroup
      orientation="horizontal"
      elementRef={groupRef}
      className="min-h-0 flex-1"
      onLayoutChanged={(layout, { isUserInteraction }) => {
        if (!isUserInteraction || !groupRef.current) return;
        // The reported percentages already reflect the resize; individual DOM widths may not.
        const panels = groupRef.current.querySelectorAll<HTMLElement>(":scope > [data-panel]");
        const available = Array.from(panels).reduce(
          (sum, panel) => sum + panel.getBoundingClientRect().width,
          0,
        );
        const next = {
          info: Math.round((available * layout["info-pane"]) / 100) || widths.info,
          controls: Math.round((available * layout["controls-pane"]) / 100) || widths.controls,
        };
        setWidths(next);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Resizing still works for this session when storage is unavailable.
        }
      }}
    >
      {info && (
        <>
          <ResizablePanel
            id="info-pane"
            inert={infoCollapsed}
            onResize={({ inPixels }) => setInfoCollapsed(inPixels === 0)}
            defaultSize={widths.info}
            minSize={200}
            maxSize="40%"
            collapsible
            groupResizeBehavior="preserve-pixel-size"
            className="flex min-h-0 flex-col"
            style={{ overflow: "hidden" }}
          >
            <QspInfoSidebar>{info}</QspInfoSidebar>
          </ResizablePanel>
          <ResizableHandle withHandle aria-label="Resize Info" />
        </>
      )}
      <ResizablePanel
        id="story-pane"
        minSize={320}
        className="flex min-h-0 flex-col"
        style={{ overflow: "hidden" }}
      >
        {story}
      </ResizablePanel>
      {controls && (
        <>
          <ResizableHandle withHandle aria-label="Resize choices" />
          <ResizablePanel
            id="controls-pane"
            defaultSize={widths.controls}
            minSize={220}
            maxSize="40%"
            groupResizeBehavior="preserve-pixel-size"
            className="flex min-h-0 flex-col"
            style={{ overflow: "hidden" }}
          >
            {controls}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}
