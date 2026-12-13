import { useMemo } from "react";

import { QspChoices, QspObjects } from "@/components/qsp-controls";
import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspStats } from "@/components/qsp-stats";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { QspWorkspaceLayout } from "@/components/qsp-workspace-layout";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { useQspPlayer } from "@/hooks/use-qsp-player";
import type { QspInlineImage } from "@/hooks/use-qsp-scene-view";
import { QspPanel } from "@/lib/qsp-engine/contracts";
import type { WorkspaceWindowId } from "@/lib/qsp-workspace-preferences";

type WorkspacePlayer = Pick<
  ReturnType<typeof useQspPlayer>,
  | "busy"
  | "compatibility"
  | "main"
  | "stats"
  | "actions"
  | "objects"
  | "disableScroll"
  | "newDescription"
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
  hiddenWindows,
}: {
  player: WorkspacePlayer;
  inlineImage?: QspInlineImage;
  hiddenWindows: WorkspaceWindowId[];
}) {
  const {
    busy,
    compatibility,
    main,
    stats,
    actions,
    objects,
    palette,
    disableScroll,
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
  const displayObjects = useMemo(
    () =>
      objects
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.image || (item.title ?? item.name).trim()),
    [objects],
  );
  const showInfo =
    !hiddenWindows.includes("info") &&
    visible[QspPanel.STAT] !== false &&
    (gameReady || Boolean(stats));
  const showChoices =
    !hiddenWindows.includes("choices") &&
    visible[QspPanel.ACTS] !== false &&
    (gameReady || actions.length > 0);
  const showInput = !hiddenWindows.includes("input") && visible[QspPanel.INPUT] === true;
  const markup = {
    compatibility,
    enabled: htmlEnabled,
    palette,
    execute,
    resolveResource,
    resourcePaths,
  };

  return (
    <TooltipProvider>
      <QspWorkspaceLayout
        inputOnly={!showChoices && showInput}
        info={showInfo && <QspStats {...markup} disableScroll={disableScroll} html={stats} />}
        story={
          !hiddenWindows.includes("story") && (
            <QspStory
              disableScroll={disableScroll}
              description={main}
              newDescription={player.newDescription}
              empty={!main}
              backgroundSrc={visible[QspPanel.MAIN] === false ? undefined : player.backgroundSrc}
            >
              {visible[QspPanel.MAIN] === false ? null : main ? (
                <QspMarkup {...markup} html={main} inlineImage={inlineImage} />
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
          )
        }
        objects={
          !hiddenWindows.includes("objects") &&
          visible[QspPanel.OBJS] !== false &&
          displayObjects.length > 0 && (
            <QspObjects
              {...{ busy, palette, displayObjects, htmlEnabled, resolveResource, selectObject }}
            />
          )
        }
        choices={
          (showChoices || showInput) && (
            <QspChoices
              {...{
                busy,
                palette,
                showChoices,
                showInput,
                htmlEnabled,
                resolveResource,
                actions,
                chooseAction,
                canChooseAction,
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
