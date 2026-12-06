import { ScrollArea } from "@base-ui/react/scroll-area";
import { cn } from "cn";

import { ScrollBar } from "@/components/ui/scroll-area";

export function QspScrollArea({
  className,
  children,
  label,
  viewportClassName,
  ...props
}: ScrollArea.Root.Props & { label: string; viewportClassName?: string }) {
  return (
    <ScrollArea.Root data-slot="scroll-area" className={cn("relative", className)} {...props}>
      <ScrollArea.Viewport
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
