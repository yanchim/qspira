import { qspCompatibility } from "./qsp-compatibility/index.ts";
import type { QspEngine } from "./qsp-engine/contracts.ts";
import { sameQspPalette, type QspPalette } from "./qsp-palette.ts";
import type { QspWorldSession } from "./qsp-world-session.ts";

export type QspDisplaySettings = {
  htmlEnabled: boolean;
  disableScroll: boolean;
  backgroundPath: string;
  palette: QspPalette;
};

export function readQspDisplay(api: QspEngine, world: QspWorldSession): QspDisplaySettings {
  const compatibility = qspCompatibility(world.name, world.resources.paths);
  return {
    htmlEnabled: api.readVariable("usehtml") !== 0,
    disableScroll: api.readVariable("disablescroll") !== 0,
    backgroundPath: api.readVariable("$backimage"),
    palette: compatibility.readPalette(api),
  };
}

// Retain the palette reference so unrelated changes don't rebuild the markup tree.
export function mergeQspDisplay(
  previous: QspDisplaySettings | undefined,
  next: QspDisplaySettings,
) {
  if (!previous || !sameQspPalette(previous.palette, next.palette)) return next;
  if (
    previous.htmlEnabled === next.htmlEnabled &&
    previous.disableScroll === next.disableScroll &&
    previous.backgroundPath === next.backgroundPath
  )
    return previous;
  return { ...next, palette: previous.palette };
}
