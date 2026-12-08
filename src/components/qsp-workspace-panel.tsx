import { cn } from "cn";
import { Boxes, ChevronDown, Info, ListOrdered } from "lucide-react";
import type { ReactNode } from "react";

import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { workspacePanels, type WorkspacePanelId } from "@/lib/qsp-workspace-preferences";

const panelIcons = {
  info: Info,
  objects: Boxes,
  choices: ListOrdered,
};

export function QspWorkspacePanelTitle({ id, title }: { id: WorkspacePanelId; title: string }) {
  const Icon = panelIcons[id];
  return (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="truncate">{title}</span>
    </>
  );
}

export function QspWorkspacePanelBody({
  id,
  children,
}: {
  id: WorkspacePanelId;
  children: ReactNode;
}) {
  return id === "info" ? (
    <QspScrollArea
      className="min-h-0 lg:flex-1"
      label={`${workspacePanels.info} content`}
      viewportClassName="h-auto max-h-[35dvh] [overflow-anchor:none] lg:h-full lg:max-h-none"
    >
      <div className="px-4 pb-4">{children}</div>
    </QspScrollArea>
  ) : (
    children
  );
}

export function QspWorkspacePanel({
  id,
  title,
  children,
  collapse,
}: {
  id: WorkspacePanelId;
  title: string;
  children: ReactNode;
  collapse?: { open: boolean; onOpenChange: (open: boolean) => void };
}) {
  return (
    <Collapsible
      render={<section />}
      id={`${id}-panel`}
      data-workspace-panel={id}
      aria-label={title}
      className={cn(
        "flex min-h-0 min-w-0 flex-col border-t border-border/60",
        id === "info" && "bg-muted/20",
      )}
      open={collapse?.open ?? true}
      onOpenChange={collapse?.onOpenChange}
    >
      <header className="flex h-12 shrink-0 items-center gap-1 px-3">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 pl-1 text-sm font-medium">
          <QspWorkspacePanelTitle id={id} title={title} />
        </h2>
        {collapse && (
          <CollapsibleTrigger
            render={<Button variant="ghost" size="icon-sm" className="pointer-coarse:size-11" />}
            aria-label={`${collapse.open ? "Collapse" : "Expand"} ${title.toLowerCase()}`}
          >
            <ChevronDown
              className={cn(
                "transition-transform motion-reduce:transition-none",
                collapse.open && "rotate-180",
              )}
            />
          </CollapsibleTrigger>
        )}
      </header>
      <CollapsibleContent keepMounted className="flex min-h-0 flex-col">
        <QspWorkspacePanelBody id={id}>{children}</QspWorkspacePanelBody>
      </CollapsibleContent>
    </Collapsible>
  );
}
