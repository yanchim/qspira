import { ChevronDown, Info } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";

export function QspInfoSidebar({
  compact = false,
  children,
}: {
  compact?: boolean;
  children: ReactNode;
}) {
  const title = (
    <>
      <Info aria-hidden="true" className="size-4" />
      Info
    </>
  );
  const content = (
    <ScrollArea
      className="min-h-0 lg:flex-1"
      viewportProps={{
        className: "h-auto max-h-[35dvh] [overflow-anchor:none] lg:h-full lg:max-h-none",
        "aria-label": "Info content",
      }}
    >
      <div className="px-4 pb-4">{children}</div>
    </ScrollArea>
  );
  return (
    <aside
      id="info-panel"
      aria-label="Info sidebar"
      className="flex min-h-0 shrink-0 flex-col border-b border-border/60 bg-muted/20 lg:h-full lg:w-full lg:border-b-0"
    >
      {compact ? (
        <Collapsible defaultOpen>
          <h2>
            <CollapsibleTrigger
              render={<Button variant="ghost" />}
              className="group/info h-12 w-full justify-start gap-2 px-4"
            >
              {title}
              <ChevronDown
                aria-hidden="true"
                className="ml-auto group-aria-expanded/info:rotate-180"
              />
            </CollapsibleTrigger>
          </h2>
          <CollapsibleContent keepMounted>{content}</CollapsibleContent>
        </Collapsible>
      ) : (
        <>
          <h2 className="flex h-12 shrink-0 items-center gap-2 px-4 text-sm font-medium">
            {title}
          </h2>
          {content}
        </>
      )}
    </aside>
  );
}
