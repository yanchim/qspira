import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { QspCompatibility } from "@/lib/qsp-compatibility";
import { imageLabel } from "@/lib/qsp-image-model";
import { readQspExec } from "@/lib/qsp-markup";

import { hasTableBackground } from "./qsp-style";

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
  const entries = [];
  for (const link of links) {
    const image = link.querySelector("img");
    const action = readQspExec(link.getAttribute("href"));
    const src = image && resolveResource(image.getAttribute("src") ?? "");
    // A mixed or incomplete icon table uses the regular renderer and its text fallbacks.
    if (!image || !action || !src) return null;
    entries.push({ action, src, label: imageLabel(image) });
  }
  return (
    <div key={key} className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
      {entries.map((entry, index) => (
        <Tooltip key={index}>
          <TooltipTrigger
            render={
              <Button
                variant="outline"
                size="icon"
                className="size-12"
                aria-label={entry.label}
                onClick={() => execute(entry.action)}
              />
            }
          >
            <img src={entry.src} alt="" className="size-9 object-contain" />
          </TooltipTrigger>
          <TooltipContent side="left" className="max-w-64 whitespace-normal">
            {entry.label}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

/** The game redraws the body on toggle. A heading does not delimit subsequent mod output. */
export function renderStatusHeading(
  anchor: Element,
  key: number,
  compatibility: QspCompatibility,
  execute: (code: string) => void,
) {
  const action = readQspExec(anchor.getAttribute("href"));
  if (!action || anchor.querySelector("img, video")) return null;
  const heading = compatibility.statusHeading?.(action, anchor.textContent);
  if (!heading) return null;
  return (
    <Button
      key={key}
      type="button"
      variant="outline"
      aria-expanded={heading.expanded}
      title={anchor.getAttribute("title") ?? undefined}
      className="my-1 w-full justify-between"
      onClick={() => execute(action)}
    >
      {heading.title}
      <ChevronDown
        data-icon="inline-end"
        aria-hidden="true"
        className={heading.expanded ? "rotate-180" : undefined}
      />
    </Button>
  );
}
