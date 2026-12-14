import { cn } from "cn";
import { GripVertical } from "lucide-react";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Workspace, useWorkspaceRef, type WorkspaceClassNames } from "react-resizable-panels";

import { QspWorkspacePanel, QspWorkspacePanelTitle } from "@/components/qsp-workspace-panel";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ResizableHandle } from "@/components/ui/resizable";
import { workspacePanels, type WorkspacePane } from "@/lib/qsp-workspace-model";
import { readWorkspaceModel, saveWorkspaceModel } from "@/lib/qsp-workspace-preferences";
import { keepHiddenWorkspacePanels, projectWorkspaceModel } from "@/lib/qsp-workspace-visibility";

const desktopQuery = "(min-width: 1024px)";
const classNames: WorkspaceClassNames<WorkspacePane> = {
  tabset: (tabset) =>
    cn(
      "flex h-full min-h-0 min-w-0 flex-col overflow-hidden",
      tabset.tabs[0]?.data === "info" && "bg-muted/20",
    ),
  header: (tabset) =>
    tabset.tabs.length === 1 && tabset.tabs[0].data === "story"
      ? "hidden"
      : "flex h-11 shrink-0 items-center gap-1 border-b border-border/60 bg-card px-3",
  tabList: "flex min-w-0 flex-1 items-center gap-1 overflow-x-auto",
  tabPanels: "flex min-h-0 flex-1 flex-col overflow-hidden",
  tabContent: "flex min-h-0 flex-1 flex-col overflow-hidden",
  dropIndicator: "pointer-events-none z-10 bg-primary/12 outline-2 -outline-offset-2 outline-ring",
  dragPreview:
    "pointer-events-none z-20 rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-sm",
};

function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function desktopSnapshot() {
  return window.matchMedia(desktopQuery).matches;
}

export function QspWorkspaceLayout({
  info,
  story,
  objects,
  choices,
  inputOnly,
}: Record<WorkspacePane, ReactNode> & {
  inputOnly: boolean;
}) {
  const isDesktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => false);
  const workspace = useWorkspaceRef<WorkspacePane>();
  const [layout, setLayout] = useState(readWorkspaceModel);
  const [infoOpen, setInfoOpen] = useState(true);
  const [showStory, showInfo, showObjects, showChoices] = [
    Boolean(story),
    Boolean(info),
    Boolean(objects),
    Boolean(choices),
  ];
  const view = useMemo(
    () => ({
      visible: { story: showStory, info: showInfo, objects: showObjects, choices: showChoices },
      inputOnly,
    }),
    [showStory, showInfo, showObjects, showChoices, inputOnly],
  );
  const appliedView = useRef(view);
  const projection = useMemo(
    () => (isDesktop ? projectWorkspaceModel(layout, view.visible, view.inputOnly) : null),
    [isDesktop, layout, view],
  );
  const content = { info, objects, choices };
  const titles = {
    ...workspacePanels,
    choices: inputOnly ? workspacePanels.input : workspacePanels.choices,
  };

  useLayoutEffect(() => {
    // Workspace owns user edits. Only external visibility changes need setModel.
    if (appliedView.current === view) return;
    appliedView.current = view;
    if (projection) workspace.current?.setModel(projection);
  }, [view, projection, workspace]);

  if (!Object.values(view.visible).some(Boolean)) {
    return (
      <Empty className="min-h-48 lg:h-full">
        <EmptyHeader>
          <EmptyTitle>No windows visible</EmptyTitle>
          <EmptyDescription>Use View to show a game window.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (!projection) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {story}
        {(["choices", "info", "objects"] as const).map(
          (id) =>
            view.visible[id] && (
              <QspWorkspacePanel
                key={id}
                id={id}
                title={titles[id]}
                collapse={id === "info" ? { open: infoOpen, onOpenChange: setInfoOpen } : undefined}
              >
                {content[id]}
              </QspWorkspacePanel>
            ),
        )}
      </div>
    );
  }

  return (
    <Workspace<WorkspacePane>
      id="qsp-workspace"
      className="h-full min-h-0 min-w-0"
      workspaceRef={workspace}
      defaultModel={projection}
      tabsetMinWidth="158px"
      tabsetMinHeight="72px"
      classNames={classNames}
      renderSeparator={() => <ResizableHandle withHandle />}
      renderTab={(tab, props) => (
        <Button
          {...props}
          size="sm"
          variant={props["aria-selected"] ? "secondary" : "ghost"}
          className={cn(
            "max-w-full min-w-0 shrink-0 gap-2",
            !tab.disableDrag && "cursor-grab touch-none active:cursor-grabbing",
          )}
          title={
            tab.disableDrag ? undefined : `Drag to move ${tab.title} (Ctrl+M to move with keyboard)`
          }
          data-panel-move={tab.disableDrag ? undefined : tab.data}
        >
          {tab.data === "story" ? (
            <span className="truncate">{tab.title}</span>
          ) : (
            <>
              <QspWorkspacePanelTitle id={tab.data} title={tab.title ?? titles[tab.data]} />
              <GripVertical aria-hidden="true" className="text-muted-foreground" />
            </>
          )}
        </Button>
      )}
      renderTabContent={({ data: id }) =>
        id === "story" ? (
          story
        ) : (
          <section
            id={`${id}-panel`}
            data-workspace-panel={id}
            aria-label={titles[id]}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {content[id]}
          </section>
        )
      }
      onModelChanged={(model, meta) => {
        if (meta.isUserInteraction) {
          const next = keepHiddenWorkspacePanels(model, layout, view.visible);
          setLayout(next);
          saveWorkspaceModel(next);
        }
      }}
    />
  );
}
