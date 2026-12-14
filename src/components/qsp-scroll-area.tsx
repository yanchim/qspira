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
    <ScrollArea.Root
      data-slot="scroll-area"
      className={cn(
        // Keep the focus border aligned with the workspace card without clipping scroll content.
        "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:border-ring has-[>:focus-visible]:after:border-2",
        "after:transition-none after:delay-500 after:duration-300 after:fade-out-0 after:fill-mode-forwards has-[>[data-transient-focus]]:after:animate-out motion-reduce:after:duration-0",
        className,
      )}
      {...props}
    >
      <ScrollArea.Viewport
        ref={viewport}
        data-slot="scroll-area-viewport"
        // Name the focusable viewport without adding another landmark inside each panel.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="group"
        aria-label={label}
        onFocus={({ target, currentTarget }) => {
          // A click can start matching :focus-visible on the next keystroke. Keep Tab focus distinct.
          if (target === currentTarget && !currentTarget.matches(":focus-visible"))
            currentTarget.dataset.transientFocus = "";
        }}
        onBlur={({ target, currentTarget }) => {
          // Switching windows blurs the viewport but leaves it as the active element.
          if (target === currentTarget && document.activeElement !== currentTarget)
            delete currentTarget.dataset.transientFocus;
        }}
        className={cn("size-full rounded-[inherit] outline-none", viewportClassName)}
      >
        {children}
      </ScrollArea.Viewport>
      <ScrollBar />
      <ScrollArea.Corner />
    </ScrollArea.Root>
  );
}
