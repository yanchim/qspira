import type { CSSProperties } from "react";

import { imageDimension } from "../../lib/qsp-image-model.ts";
import { colorKey, paletteColor, type QspPalette } from "../../lib/qsp-palette.ts";

// Layout and typography used by QSP stories. Resource-loading CSS and page-wide
// positioning are deliberately excluded; media goes through the resource resolver.
const properties = [
  "color",
  "backgroundColor",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontFamily",
  "textAlign",
  "verticalAlign",
  "whiteSpace",
  "textDecoration",
  "lineHeight",
  "display",
  "flexDirection",
  "visibility",
  "opacity",
  "overflow",
  "overflowWrap",
  "wordWrap",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "boxSizing",
  "margin",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "padding",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "border",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "borderColor",
  "borderWidth",
  "borderStyle",
  "borderRadius",
  "borderCollapse",
  "borderSpacing",
  "outline",
  "outlineOffset",
  "tableLayout",
  "alignItems",
  "justifyContent",
  "gap",
  "float",
  "objectFit",
] as const;

function dimension(value: string | null): string | undefined {
  if (!value || !/^\d+(?:\.\d+)?%?$/.test(value.trim())) return undefined;
  return value.trim().endsWith("%") ? value.trim() : `${value.trim()}px`;
}

/** Flattening these tables would discard a background on the table, a cell, or its contents. */
export function hasTableBackground(table: HTMLTableElement) {
  const selector = '[bgcolor], [style*="background" i]';
  return table.matches(selector) || !!table.querySelector(selector);
}

// A label can sit inside a colored cell or carry the surface on the link itself.
function hasFixedBackground(node: Element, palette: QspPalette): boolean {
  for (let el: Element | null = node; el; el = el.parentElement) {
    const value = (el as HTMLElement).style?.backgroundColor || el.getAttribute("bgcolor");
    if (!value) continue;
    const color = colorKey(value);
    if (color) return !(color in palette.backgrounds);
  }
  return false;
}

// Tailwind's media reset (height: auto) wins over presentation attributes.
export function mediaSize(node: Element): CSSProperties {
  const size: CSSProperties = {};
  for (const key of ["width", "height"] as const) {
    const attr = node.getAttribute(key)?.trim();
    const value =
      (node as HTMLElement).style?.[key] ||
      (attr?.endsWith("%") ? dimension(attr) : imageDimension(node, key));
    if (value) size[key] = value;
  }
  return size;
}

export function qspStyle(node: Element, palette?: QspPalette): CSSProperties {
  const style: Record<string, string> = {};
  const tag = node.tagName.toLowerCase();
  const align = node.getAttribute("align") ?? "";
  const valign = node.getAttribute("valign") ?? "";
  if (["left", "right", "center", "justify", "start", "end"].includes(align))
    style.textAlign = align;
  if (["top", "middle", "bottom", "baseline"].includes(valign)) style.verticalAlign = valign;
  if (node.hasAttribute("nowrap")) style.whiteSpace = "nowrap";
  if (["table", "td", "th", "col", "colgroup"].includes(tag)) {
    for (const key of ["width", "height"] as const) {
      const value = dimension(node.getAttribute(key));
      if (value) style[key] = value;
    }
  }
  const legacy = node.ownerDocument.createElement("span").style;
  legacy.color = node.getAttribute("color") ?? "";
  legacy.backgroundColor = node.getAttribute("bgcolor") ?? "";
  if (legacy.color) style.color = legacy.color;
  if (legacy.backgroundColor) style.backgroundColor = legacy.backgroundColor;
  if (tag === "font") {
    const face = node.getAttribute("face");
    if (face) {
      legacy.fontFamily = face;
      if (legacy.fontFamily) style.fontFamily = legacy.fontFamily;
    }
    const size = node.getAttribute("size") ?? "";
    if (/^[+-]?\d$/.test(size)) {
      const level = /^[+-]/.test(size) ? 3 + Number(size) : Number(size);
      style.fontSize = ["0.625em", "0.8125em", "1em", "1.125em", "1.5em", "2em", "3em"][
        Math.max(1, Math.min(7, level)) - 1
      ];
    }
  }
  const source = (node as HTMLElement).style;
  if (!source) return style as CSSProperties;
  for (const key of properties) {
    const value = source[key];
    if (value) style[key] = value;
  }
  // Calendar arrival windows use RGB stripes. Only copy numeric, self-contained gradients.
  if (
    /^(?:repeating-)?linear-gradient\((?:[\d\s.,%()+/-]|deg|px|rgba?)+\)$/i.test(
      source.backgroundImage,
    )
  )
    style.backgroundImage = source.backgroundImage;
  if (["relative", "absolute", "static"].includes(source.position)) {
    style.position = source.position;
    if (source.position === "relative") style.isolation = "isolate";
    for (const key of ["left", "right", "top", "bottom"] as const) {
      if (source[key]) style[key] = source[key];
    }
  }
  if (palette) {
    if (style.color && !hasFixedBackground(node, palette))
      style.color = paletteColor(style.color, palette.foregrounds);
    if (style.backgroundColor)
      style.backgroundColor = paletteColor(style.backgroundColor, palette.backgrounds);
  }
  return style as CSSProperties;
}
