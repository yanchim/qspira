import { ImageOff, Info } from "lucide-react";
import { useMemo, useState } from "react";

import { QspControls } from "@/components/qsp-controls";
import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { QspWorkspaceLayout } from "@/components/qsp-workspace-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { useQspPlayer } from "@/hooks/use-qsp-player";
import type { QspInlineImage } from "@/hooks/use-qsp-scene-view";
import { QspPanel } from "@/lib/qsp-engine/contracts";
import { parseQspMarkup } from "@/lib/qsp-markup";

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
  | "backgroundSrc"
  | "resolveResource"
  | "execute"
  | "chooseAction"
  | "canChooseAction"
  | "selectObject"
  | "submitInput"
  | "updateInput"
>;

export function QspWorkspace({
  player,
  inlineImage,
}: {
  player: WorkspacePlayer;
  inlineImage?: QspInlineImage;
}) {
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
    return parseQspMarkup(stats).images.some((path) => !resourcePaths.has(path));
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
      resourcePaths={resourcePaths}
      status={status}
      inlineImage={status ? undefined : inlineImage}
    />
  );

  return (
    <TooltipProvider>
      <QspWorkspaceLayout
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
