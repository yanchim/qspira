import { cn } from "cn";
import { BookOpen } from "lucide-react";
import type { ReactNode } from "react";

import { CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";

export function QspStory({
  children,
  empty,
  viewSrc,
  backgroundSrc,
}: {
  children: ReactNode;
  empty: boolean;
  viewSrc?: string;
  backgroundSrc?: string;
}) {
  return (
    <section
      className="flex min-h-[45dvh] min-w-0 flex-1 flex-col bg-contain bg-center bg-no-repeat lg:min-h-0"
      style={backgroundSrc ? { backgroundImage: `url("${backgroundSrc}")` } : undefined}
      aria-label="Story"
    >
      <ScrollArea
        className="flex min-h-0 flex-auto flex-col lg:flex-1"
        viewportProps={{
          "aria-label": "Story content",
          className: "flex h-auto min-h-0 flex-auto flex-col lg:h-full",
        }}
      >
        <CardContent
          className={cn(
            "min-h-[45dvh] shrink-0 grow px-5 py-6 text-[15px] leading-7 break-words whitespace-pre-line md:px-8 md:py-8 lg:min-h-full",
            empty && "flex flex-col",
          )}
        >
          {viewSrc && (
            <img
              className="mx-auto mb-5 max-h-[45vh] max-w-full object-contain"
              src={viewSrc}
              alt="Game illustration"
            />
          )}
          {children}
        </CardContent>
      </ScrollArea>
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
