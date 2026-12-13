import { createElement, useMemo, type ReactNode } from "react";

import { qspStyle } from "@/components/qsp-markup/qsp-style";
import type { QspListItem } from "@/lib/qsp-engine/contracts";
import { imageFileLabel, imageLabel } from "@/lib/qsp-image-model";
import { parseQspMarkup } from "@/lib/qsp-markup";
import type { QspPalette } from "@/lib/qsp-palette";

// The enclosing button owns the action. Preserve inline emphasis without nested controls.
const inlineTags = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "del",
  "small",
  "sub",
  "sup",
  "code",
]);

export function QspListLabel({
  item,
  html,
  resolveResource,
  fallback,
  palette,
}: {
  item: QspListItem;
  html: boolean;
  resolveResource: (path: string) => string | undefined;
  fallback: string;
  palette?: QspPalette;
}) {
  const label = item.title ?? item.name;
  const body = useMemo(
    () => (html && /[<&]/.test(label) ? parseQspMarkup(label).body : undefined),
    [label, html],
  );
  const hasName = body ? !!(body.textContent.trim() || body.querySelector("img")) : !!label.trim();

  function icon(path: string, alt: string, key: number) {
    const src = resolveResource(path);
    return src ? (
      <img
        key={key}
        src={src}
        alt={alt}
        className="inline-block size-6 object-contain align-middle"
      />
    ) : (
      alt
    );
  }
  function part(node: Node, key: number): ReactNode {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (!(node instanceof Element) || node.matches("script, style, template")) return null;
    const tag = node.tagName.toLowerCase();
    if (tag === "img") return icon(node.getAttribute("src") ?? "", imageLabel(node), key);
    if (tag === "br") return "\n";
    const { color, backgroundColor, fontFamily, fontWeight, fontSize, fontStyle, textDecoration } =
      qspStyle(node, palette);
    return createElement(
      inlineTags.has(tag) ? tag : "span",
      {
        key,
        style: {
          color,
          backgroundColor,
          fontFamily,
          fontWeight,
          fontSize,
          fontStyle,
          textDecoration,
        },
        title: node.getAttribute("title") || undefined,
      },
      ...Array.from(node.childNodes, part),
    );
  }
  return (
    <span className="min-w-0 break-words whitespace-pre-line">
      {item.image && icon(item.image, hasName ? "" : imageFileLabel(item.image), -1)}
      {hasName ? (body ? Array.from(body.childNodes, part) : label) : !item.image && fallback}
    </span>
  );
}
