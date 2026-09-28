import { ImageOff, Info } from "lucide-react";
import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { QspControls } from "@/components/qsp-controls";
import { QspInfoSidebar } from "@/components/qsp-info-sidebar";
import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { useQspPlayer } from "@/hooks/use-qsp-player";
import { QspPanel } from "@/lib/qsp-engine/contracts";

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

function WorkspaceLayout({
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

type WorkspacePlayer = Pick<
  ReturnType<typeof useQspPlayer>,
  | "busy"
  | "compatibility"
  | "main"
  | "stats"
  | "actions"
  | "objects"
  | "palette"
  | "htmlEnabled"
  | "visible"
  | "userInput"
  | "resourcePaths"
  | "gameReady"
  | "phase"
  | "viewSrc"
  | "backgroundSrc"
  | "resolveResource"
  | "execute"
  | "chooseAction"
  | "canChooseAction"
  | "selectObject"
  | "submitInput"
  | "updateInput"
>;

export function QspWorkspace({ player }: { player: WorkspacePlayer }) {
  const {
    busy,
    compatibility,
    main,
    stats,
    actions,
    objects,
    palette,
    htmlEnabled,
    visible,
    userInput,
    resourcePaths,
    gameReady,
    phase,
    viewSrc,
    resolveResource,
    execute,
    chooseAction,
    canChooseAction,
    selectObject,
    submitInput,
    updateInput,
  } = player;
  const [objectsOpen, setObjectsOpen] = useState(true);
  const missingStatusImages = useMemo(() => {
    if (!htmlEnabled || !stats) return false;
    const body = new DOMParser().parseFromString(stats, "text/html").body;
    return Array.from(body.querySelectorAll("img[src]")).some(
      (image) => !resourcePaths.has(image.getAttribute("src") ?? ""),
    );
  }, [htmlEnabled, stats, resourcePaths]);
  const displayObjects = useMemo(
    () =>
      objects
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.image || (item.title ?? item.name).trim()),
    [objects],
  );
  const hasControls =
    visible[QspPanel.ACTS] !== false ||
    visible[QspPanel.INPUT] === true ||
    (visible[QspPanel.OBJS] !== false && displayObjects.length > 0);
  const markup = (html: string, status = false) => (
    <QspMarkup
      compatibility={compatibility}
      html={html}
      enabled={htmlEnabled}
      palette={palette}
      execute={execute}
      resolveResource={resolveResource}
      status={status}
    />
  );

  return (
    <TooltipProvider>
      <WorkspaceLayout
        info={
          visible[QspPanel.STAT] !== false && (
            <>
              {missingStatusImages && (
                <Alert className="mb-4">
                  <ImageOff />
                  <AlertTitle>Some images are hidden</AlertTitle>
                  <AlertDescription>
                    Select the matching resource folder to show game icons and illustrations.
                  </AlertDescription>
                </Alert>
              )}
              {stats ? (
                <div className="text-sm leading-6 break-words whitespace-pre-line">
                  {markup(stats, true)}
                </div>
              ) : (
                <Empty className="min-h-32 p-3">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Info />
                    </EmptyMedia>
                    <EmptyDescription>No information yet.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </>
          )
        }
        story={
          <QspStory
            empty={!main}
            backgroundSrc={visible[QspPanel.MAIN] === false ? undefined : player.backgroundSrc}
            viewSrc={visible[QspPanel.VIEW] === false ? undefined : viewSrc}
          >
            {visible[QspPanel.MAIN] === false ? null : main ? (
              markup(main)
            ) : player.backgroundSrc ? null : (
              <QspStoryEmpty
                title={
                  phase === "error"
                    ? "Could not open story"
                    : gameReady
                      ? "Nothing to show yet"
                      : "No story open"
                }
                description={
                  phase === "error"
                    ? "Choose the game again to retry, or open another .qsp file."
                    : gameReady
                      ? "The game has not provided story text for this scene."
                      : "Opening the story…"
                }
              />
            )}
          </QspStory>
        }
        controls={
          hasControls && (
            <QspControls
              {...{
                busy,
                visible,
                displayObjects,
                htmlEnabled,
                resolveResource,
                objectsOpen,
                setObjectsOpen,
                actions,
                chooseAction,
                canChooseAction,
                selectObject,
                userInput,
                submitInput,
                updateInput,
              }}
            />
          )
        }
      />
    </TooltipProvider>
  );
}
