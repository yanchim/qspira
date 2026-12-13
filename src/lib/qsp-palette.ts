import type { QspEngine } from "./qsp-engine/contracts.ts";

export type QspPalette = {
  backgrounds: Record<string, string>;
  foregrounds: Record<string, string>;
};

function sameColors(first: Record<string, string>, second: Record<string, string>) {
  const keys = Object.keys(first);
  return (
    keys.length === Object.keys(second).length && keys.every((key) => first[key] === second[key])
  );
}

export function sameQspPalette(previous: QspPalette | undefined, next: QspPalette) {
  return (
    previous !== undefined &&
    sameColors(previous.backgrounds, next.backgrounds) &&
    sameColors(previous.foregrounds, next.foregrounds)
  );
}

/** Canonicalize opaque colors without confusing translucent overlays with surfaces. */
export function colorKey(value: string): string | undefined {
  const color = value.trim().toLowerCase();
  const named: Record<string, string> = { white: "#ffffff", black: "#000000" };
  if (named[color]) return named[color];
  if (/^#[\da-f]{6}$/.test(color)) return color;
  if (/^#[\da-f]{3}$/.test(color))
    return `#${Array.from(color.slice(1), (digit) => digit + digit).join("")}`;
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(color);
  if (!rgb) return undefined;
  const channels = rgb.slice(1).map(Number);
  if (channels.some((channel) => channel > 255)) return undefined;
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function qspColor(value: number): string {
  return `#${[0, 8, 16].map((shift) => ((value >>> shift) & 255).toString(16).padStart(2, "0")).join("")}`;
}

export function readQspPalette(
  api: Pick<QspEngine, "readVariable" | "readVariableByKey">,
): QspPalette {
  // QSP uses zero for the player default. RGB(0, 0, 0) is -16777216.
  const background = api.readVariable("bcolor");
  const foreground = api.readVariable("fcolor");
  // Games repeat their base colors in markup. Map those to the player theme
  // while keeping independent accents.
  const backgrounds: Record<string, string> = {
    "#ffffff": "var(--background)",
    "#000000": "var(--background)",
  };
  const foregrounds: Record<string, string> = {
    "#ffffff": "var(--foreground)",
    "#000000": "var(--foreground)",
  };
  if (background) backgrounds[qspColor(background)] = "var(--background)";
  if (foreground) foregrounds[qspColor(foreground)] = "var(--foreground)";
  return { backgrounds, foregrounds };
}

export function paletteColor(value: string, colors: Record<string, string>): string {
  const key = colorKey(value);
  return (key && colors[key]) || value;
}
