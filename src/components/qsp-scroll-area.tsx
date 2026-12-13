import { ScrollArea } from "@base-ui/react/scroll-area";
import { cn } from "cn";
import { useLayoutEffect, useRef } from "react";

import { ScrollBar } from "@/components/ui/scroll-area";

export function QspScrollArea({
  className,
  children,
  label,
  viewportClassName,
  description,
  newDescription,
  disableScroll,
  ...props
}: ScrollArea.Root.Props & {
  label: string;
  viewportClassName?: string;
  description?: string;
  newDescription?: boolean;
  disableScroll?: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const previous = useRef(description);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = description;
    const element = viewport.current;
    if (!element || !description || before === description) return;
    // Keep the reading position on redraws. Only appended text follows the bottom.
    if (newDescription) element.scrollTop = 0;
    else if (!disableScroll && before && description.startsWith(before))
      element.scrollTop = element.scrollHeight;
  }, [description, newDescription, disableScroll]);

  return (
    <ScrollArea.Root data-slot="scroll-area" className={cn("relative", className)} {...props}>
      <ScrollArea.Viewport
        ref={viewport}
        data-slot="scroll-area-viewport"
        // Name the focusable viewport without adding another landmark inside each panel.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="group"
        aria-label={label}
        className={cn(
          "size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1",
          viewportClassName,
        )}
      >
        {children}
      </ScrollArea.Viewport>
      <ScrollBar />
      <ScrollArea.Corner />
    </ScrollArea.Root>
  );
}
