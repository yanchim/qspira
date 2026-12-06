import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { QspCompatibility } from "@/lib/qsp-compatibility";
import { readQspExec } from "@/lib/qsp-markup";

/** The game redraws the body on toggle. A heading does not delimit subsequent mod output. */
export function renderQspStatusHeading(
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
