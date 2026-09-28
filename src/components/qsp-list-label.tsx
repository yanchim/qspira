import { useMemo } from "react";

import type { QspListItem } from "@/lib/qsp-engine/contracts";
import { imageFileLabel, imageLabel } from "@/lib/qsp-image-model";

type LabelPart = string | { path: string; alt: string };

function labelParts(node: Node): LabelPart[] {
  if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? ""];
  if (!(node instanceof Element) || node.matches("script, style, template")) return [];
  if (node.tagName === "IMG")
    return [{ path: node.getAttribute("src") ?? "", alt: imageLabel(node) }];
  if (node.tagName === "BR") return ["\n"];
  return Array.from(node.childNodes).flatMap(labelParts);
}

export function QspListLabel({
  item,
  html,
  resolveResource,
  fallback,
}: {
  item: QspListItem;
  html: boolean;
  resolveResource: (path: string) => string | undefined;
  fallback: string;
}) {
  const parts = useMemo(() => {
    const label = item.title ?? item.name;
    const name =
      html && /[<&]/.test(label)
        ? labelParts(new DOMParser().parseFromString(label, "text/html").body)
        : [label];
    const hasName = name.some((part) => typeof part !== "string" || part.trim());
    if (item.image)
      name.unshift({ path: item.image, alt: hasName ? "" : imageFileLabel(item.image) });
    return item.image || hasName ? name : [fallback];
  }, [item, html, fallback]);
  return (
    <span className="min-w-0 break-words whitespace-pre-line">
      {parts.map((part, index) => {
        if (typeof part === "string") return part;
        const src = resolveResource(part.path);
        return src ? (
          <img
            key={index}
            src={src}
            alt={part.alt}
            className="inline-block size-6 object-contain align-middle"
          />
        ) : (
          part.alt
        );
      })}
    </span>
  );
}
