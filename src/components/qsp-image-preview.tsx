import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useQspPreviewLayout } from "@/hooks/use-qsp-preview-layout";
import type { ResizeEdge } from "@/lib/qsp-preview-layout";
import { cn } from "@/lib/utils";

const resizeHandles = {
  n: "inset-x-3 -top-1 h-3 cursor-ns-resize",
  s: "inset-x-3 -bottom-1 h-3 cursor-ns-resize",
  e: "inset-y-3 -right-1 w-3 cursor-ew-resize",
  w: "inset-y-3 -left-1 w-3 cursor-ew-resize",
  ne: "-top-1 -right-1 size-4 cursor-nesw-resize",
  nw: "-top-1 -left-1 size-4 cursor-nwse-resize",
  se: "-right-1 -bottom-1 size-4 cursor-nwse-resize",
  sw: "-bottom-1 -left-1 size-4 cursor-nesw-resize",
} satisfies Record<ResizeEdge, string>;

function PreviewPopup({ src, alt }: { src: string; alt: string }) {
  const layout = useQspPreviewLayout(src);
  return (
    <div
      ref={layout.frame}
      className="[container-type:size] pointer-events-none fixed inset-2 z-50"
    >
      <DialogPrimitive.Popup
        ref={layout.popup}
        initialFocus={layout.popup}
        data-slot="dialog-content"
        aria-modal={false}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home plus -"
        onKeyDown={layout.moveByKey}
        onPointerMove={layout.drag}
        onLostPointerCapture={layout.endDrag}
        style={layout.position}
        className={cn(
          "pointer-events-auto absolute min-h-12 w-max max-w-full min-w-12 rounded-xl bg-popover p-3 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/10 transition-none duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
          !layout.width && "sm:max-w-[min(44rem,100%)]",
        )}
      >
        <DialogTitle className="sr-only">Image preview</DialogTitle>
        <DialogDescription className="sr-only">
          Drag an edge or corner to resize, or use the plus and minus keys. Use the arrow keys to
          move the preview or Home to center it.
        </DialogDescription>
        <img
          className={cn(
            "mx-auto max-w-full cursor-grab touch-none rounded-md object-contain select-none active:cursor-grabbing",
            !layout.width && "max-h-[65dvh]",
          )}
          ref={layout.image}
          style={layout.width ? { width: layout.width } : undefined}
          src={src}
          alt={alt}
          draggable={false}
          onPointerDown={(event) => layout.startDrag(event)}
        />
        {(Object.keys(resizeHandles) as ResizeEdge[]).map((edge) => (
          <span
            key={edge}
            data-resize-edge={edge}
            aria-hidden="true"
            className={`absolute touch-none select-none ${resizeHandles[edge]}`}
            onPointerDown={(event) => layout.startDrag(event, edge)}
          />
        ))}
        <DialogClose
          render={
            <Button
              variant="secondary"
              size="icon-sm"
              className="absolute top-2 right-2 shadow-sm"
            />
          }
        >
          <XIcon aria-hidden="true" />
          <span className="sr-only">Close</span>
        </DialogClose>
      </DialogPrimitive.Popup>
    </div>
  );
}

export function QspImagePreview({
  src,
  alt = "Game illustration",
  onClose,
  suspended = false,
  children,
}: {
  src: string;
  alt?: string;
  onClose?: () => void;
  suspended?: boolean;
  children?: ReactNode;
}) {
  return (
    <Dialog
      modal={false}
      disablePointerDismissal
      open={onClose ? !suspended : undefined}
      onOpenChange={(open, details) => {
        if (open || suspended) return;
        if (details.reason === "trigger-press") details.cancel();
        else onClose?.();
      }}
    >
      {children}
      <DialogPortal keepMounted={Boolean(onClose)}>
        <PreviewPopup src={src} alt={alt} />
      </DialogPortal>
    </Dialog>
  );
}

export function QspPortraitHeading({ src, children }: { src: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-left sm:gap-4">
      <QspImagePreview src={src} alt="Character portrait">
        <DialogTrigger
          render={
            <Button
              variant="outline"
              className="h-20 w-16 shrink-0 cursor-zoom-in overflow-hidden p-0 sm:h-28 sm:w-24"
              aria-label="Enlarge character portrait"
            />
          }
        >
          <img className="size-full object-contain" src={src} alt="" />
        </DialogTrigger>
      </QspImagePreview>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
