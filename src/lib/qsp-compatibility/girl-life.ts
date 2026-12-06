import { readQspExec } from "../qsp-markup.ts";
import { colorKey, readQspPalette } from "../qsp-palette.ts";
import { resourcePath } from "../qsp-resource-path.ts";
import type { ResourcePaths } from "../qsp-resources.ts";
import { plainText } from "../qsp-text.ts";
import { readGirlLifeCart } from "./girl-life-cart.ts";
import { findGirlLifePortraitHeading, readGirlLifeOverview } from "./girl-life-overview.ts";
import type { QspCompatibility } from "./index.ts";

const blankPreview = "images/pc/items/blank.jpg";

function findThemePreviews(body: HTMLElement): ReadonlySet<Element> {
  const previews = new Set<Element>();
  for (const link of body.querySelectorAll("td[bgcolor] > a[href]")) {
    const action = readQspExec(link.getAttribute("href"));
    if (
      action &&
      /^\s*\$cfg_vars\[['"]theme_main_name['"]\]\s*=/i.test(action) &&
      /&\s*gs\s+['"]themes['"]\s*,\s*['"]set_theme['"]/i.test(action)
    )
      previews.add(link.parentElement!);
  }
  return previews;
}

export function matchesGirlLife(name: string, paths: ResourcePaths): boolean {
  return (
    name.toLowerCase() === "glife.qsp" ||
    (paths.has(blankPreview) && paths.has("images/system/icons/clothing/clothes.png"))
  );
}

/** Girl Life conventions are kept out of the general QSP renderer. */
export const girlLife = {
  readOverview: readGirlLifeOverview,
  portraitHeading: findGirlLifePortraitHeading,
  findColorPreviews: findThemePreviews,
  readCart: readGirlLifeCart,
  preferredEngine: "legacy",
  readPalette(api) {
    const palette = readQspPalette(api);
    for (const [key, token] of [
      ["table_bg", "--background"],
      ["table_bg_alt", "--muted"],
    ]) {
      const color = colorKey(api.readVariableByKey("$theme_hex", key));
      if (color && !(color in palette.backgrounds)) palette.backgrounds[color] = `var(${token})`;
    }
    return palette;
  },
  statusHeading(action, text) {
    if (!/^\s*stat_hide\[['"][^'"]+['"]\]/i.test(action)) return;
    const match = /^([▲▼△▽])\s*(.+)$/s.exec(text.replace(/\u00a0/g, " ").trim());
    if (!match) return;
    const title = match[2].trim();
    return {
      title,
      expanded: match[1] === "▲" || match[1] === "△",
    };
  },
  isEmptyPreview: (path: string) => resourcePath(path) === blankPreview,
  isSelectionImage: (path: string) => {
    const normalized = resourcePath(path);
    return normalized.startsWith("images/pc/items/") && !normalized.endsWith("/blank.jpg");
  },
  isConsoleObject: (label: string) => label.trim().toLowerCase() === "console",
  modDirectory: (prompt: string) =>
    /^input mod name(?:\s*\(|$)/i.test(plainText(prompt).trim()) ? "mod" : undefined,
} satisfies QspCompatibility;
