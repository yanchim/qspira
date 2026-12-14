import { cn } from "cn";
import { BookOpen } from "lucide-react";
import type { ReactNode } from "react";

import { QspScrollArea } from "@/components/qsp-scroll-area";
import { CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { workspacePanels } from "@/lib/qsp-workspace-model";

export function QspStory({
  children,
  empty,
  backgroundSrc,
  disableScroll,
  description,
  newDescription,
}: {
  children: ReactNode;
  empty: boolean;
  backgroundSrc?: string;
  disableScroll?: boolean;
  description?: string;
  newDescription?: boolean;
}) {
  return (
    <section
      data-workspace-panel="story"
      className="flex min-h-[45dvh] min-w-0 flex-1 flex-col bg-contain bg-center bg-no-repeat lg:min-h-0"
      style={backgroundSrc ? { backgroundImage: `url("${backgroundSrc}")` } : undefined}
      aria-label={workspacePanels.story}
    >
      <QspScrollArea
        description={description}
        data-qsp-hints=""
        newDescription={newDescription}
        disableScroll={disableScroll}
        className="flex min-h-0 flex-auto flex-col lg:flex-1"
        label={`${workspacePanels.story} content`}
        viewportClassName="flex h-auto min-h-0 flex-auto flex-col lg:h-full"
      >
        <CardContent
          className={cn(
            "min-h-[45dvh] shrink-0 grow px-5 py-6 text-[15px] leading-7 break-words whitespace-pre-line md:px-8 md:py-8 lg:min-h-full",
            empty && "flex flex-col",
          )}
        >
          {children}
        </CardContent>
      </QspScrollArea>
    </section>
  );
}

export function QspStoryEmpty({ title, description }: { title: string; description: string }) {
  return (
    <Empty className="min-h-48">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BookOpen />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
