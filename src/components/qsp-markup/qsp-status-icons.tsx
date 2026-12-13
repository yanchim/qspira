import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { useRef, useState, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { imageDimension, imageLabel } from "@/lib/qsp-image-model";
import { readQspExec } from "@/lib/qsp-markup";

import { hasTableBackground } from "./qsp-style";

type StatusIcon = { action: string; src: string; label: string; size: number };
const tooltipSides = ["top", "bottom", "right"] as const;

export function renderQspStatusIcons(
  table: HTMLTableElement,
  key: number,
  execute: (code: string) => void,
  resolveResource: (path: string) => string | undefined,
): ReactNode {
  if (table.textContent.trim() || table.querySelector("video")) return null;
  const images = table.querySelectorAll("img");
  const links = table.querySelectorAll("a");
  if (!links.length || images.length !== links.length) return null;
  if (hasTableBackground(table)) return null;
  if (Array.from(table.querySelectorAll("td, th")).some((cell) => !cell.querySelector("a")))
    return null;
  const entries: StatusIcon[] = [];
  for (const link of links) {
    const image = link.querySelector("img");
    const action = readQspExec(link.getAttribute("href"));
    const src = image && resolveResource(image.getAttribute("src") ?? "");
    // A mixed or incomplete icon table uses the regular renderer and its text fallbacks.
    if (!image || !action || !src) return null;
    entries.push({
      action,
      src,
      label: imageLabel(image),
      size: imageDimension(image, "height") ?? imageDimension(image, "width") ?? 36,
    });
  }
  return <StatusIconGrid key={key} entries={entries} execute={execute} />;
}

function StatusIconGrid({
  entries,
  execute,
}: {
  entries: StatusIcon[];
  execute: (code: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  return (
    <div ref={grid} className="flex flex-wrap gap-2">
      {entries.map((entry, index) => (
        <StatusIconButton key={index} entry={entry} grid={grid} execute={execute} />
      ))}
    </div>
  );
}

function StatusIconButton({
  entry,
  grid,
  execute,
}: {
  entry: StatusIcon;
  grid: RefObject<HTMLDivElement | null>;
  execute: (code: string) => void;
}) {
  const icon = useRef<HTMLButtonElement>(null);
  const [side, setSide] = useState<(typeof tooltipSides)[number]>("top");

  function distancesToGridEdge() {
    const button = icon.current?.getBoundingClientRect();
    const group = grid.current?.getBoundingClientRect();
    if (!button || !group) return;
    return {
      top: button.top - group.top,
      right: group.right - button.right,
      bottom: group.bottom - button.bottom,
      left: button.left - group.left,
    };
  }

  return (
    <Tooltip
      disableHoverablePopup
      onOpenChange={(open) => {
        if (!open) return;
        const distances = distancesToGridEdge();
        if (distances)
          setSide(
            tooltipSides.reduce((nearest, edge) =>
              distances[edge] < distances[nearest] ? edge : nearest,
            ),
          );
      }}
    >
      <TooltipTrigger
        render={
          <Button
            ref={icon}
            variant="outline"
            size="icon"
            className="aspect-square h-auto max-w-full p-1.5"
            style={{ width: entry.size + 14 }}
            aria-label={entry.label}
            onClick={() => execute(entry.action)}
          />
        }
      >
        <img src={entry.src} alt="" className="size-full object-contain" />
      </TooltipTrigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner
          side={side}
          sideOffset={({ side: placement }) => {
            // Align to the button but clear the grid, including when the popup flips.
            if (placement === "inline-start" || placement === "inline-end") return 8;
            return 8 + Math.max(0, distancesToGridEdge()?.[placement] ?? 0);
          }}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "end" }}
          className="isolate z-50"
        >
          <TooltipPrimitive.Popup
            data-slot="tooltip-content"
            className="w-fit max-w-64 origin-(--transform-origin) rounded-md bg-foreground px-3 py-1.5 text-xs break-words whitespace-normal text-background data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            {entry.label}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </Tooltip>
  );
}
