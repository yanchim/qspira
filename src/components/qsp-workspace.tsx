import { useMemo } from "react";

import { QspChoices, QspObjects } from "@/components/qsp-controls";
import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspShortcuts } from "@/components/qsp-shortcuts";
import { QspStats } from "@/components/qsp-stats";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { QspWorkspaceLayout } from "@/components/qsp-workspace-layout";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { QspPlayer } from "@/hooks/use-qsp-player";
import { QspPanel } from "@/lib/qsp-engine/contracts";
import type { WorkspaceWindowId } from "@/lib/qsp-workspace-model";

type Props = Pick<QspPlayer, "screen" | "commands"> & {
  session: Pick<QspPlayer["session"], "busy" | "gameReady" | "phase">;
  hiddenWindows: WorkspaceWindowId[];
};

export function QspWorkspace({ session, screen, commands, hiddenWindows }: Props) {
  const { busy, gameReady, phase } = session;
  const {
    compatibility,
    main,
    stats,
    actions,
    objects,
    palette,
    disableScroll,
    htmlEnabled,
    visible,
    resourcePaths,
    resolveResource,
  } = screen;
  const { execute, selectObject, ...choiceControls } = commands;
  const listProps = { busy, palette, htmlEnabled, resolveResource };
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
      <QspShortcuts screen={screen} commands={commands} showChoices={showChoices} />
      {phase === "idle" ? (
        <QspStory empty>
          <QspStoryEmpty title="No story open" description="Choose a .qsp file to start reading." />
        </QspStory>
      ) : (
        <QspWorkspaceLayout
          inputOnly={!showChoices && showInput}
          info={showInfo && <QspStats {...markup} disableScroll={disableScroll} html={stats} />}
          story={
            !hiddenWindows.includes("story") && (
              <QspStory
                disableScroll={disableScroll}
                description={main}
                newDescription={screen.newDescription}
                empty={!main}
                backgroundSrc={visible[QspPanel.MAIN] === false ? undefined : screen.backgroundSrc}
              >
                {visible[QspPanel.MAIN] === false ? null : main ? (
                  <QspMarkup {...markup} html={main} inlineImage={screen.sceneView.inlineImage} />
                ) : screen.backgroundSrc ? null : (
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
                {...listProps}
                displayObjects={displayObjects}
                selectObject={selectObject}
              />
            )
          }
          choices={
            (showChoices || showInput) && (
              <QspChoices
                {...listProps}
                {...choiceControls}
                showChoices={showChoices}
                showInput={showInput}
                actions={actions}
              />
            )
          }
        />
      )}
    </TooltipProvider>
  );
}
