import { imageDimension, imageLabel } from "@/lib/qsp-image-model";
import type { QspPalette } from "@/lib/qsp-palette";

import { mediaSize, qspStyle } from "./qsp-style";

export function imageChoiceLabel(anchor: Element): string {
  const image = anchor.querySelector("img");
  const explicit =
    anchor.getAttribute("title") || image?.getAttribute("alt") || image?.getAttribute("title");
  if (explicit) return explicit;
  const cell = anchor.closest("td");
  const row = cell?.parentElement;
  if (cell instanceof HTMLTableCellElement && row instanceof HTMLTableRowElement) {
    let previous = row.previousElementSibling;
    while (previous) {
      if (previous instanceof HTMLTableRowElement) {
        const heading = previous.cells[cell.cellIndex];
        if (heading?.tagName === "TH" && heading.textContent?.trim())
          return `Change ${heading.textContent.trim()}`;
      }
      previous = previous.previousElementSibling;
    }
  }
  return "Choose item";
}

export function QspImage({
  node,
  src,
  palette,
  choice = false,
}: {
  node: Element;
  src?: string;
  palette?: QspPalette;
  choice?: boolean;
}) {
  const link = node.closest("a[href]");
  if (!src) {
    if (!link) return null;
    return link.textContent.trim() ? node.getAttribute("alt") : imageLabel(node);
  }
  const width = imageDimension(node, "width");
  const height = imageDimension(node, "height");
  const title = node.getAttribute("title") || undefined;
  const size = mediaSize(node);
  if (choice)
    return (
      <img
        src={src}
        title={title}
        alt={node.getAttribute("alt") ?? title ?? ""}
        style={{ aspectRatio: "4 / 5", ...size }}
        className="block max-h-[75dvh] max-w-full object-contain"
      />
    );
  const small = [width, height].some((size) => size !== undefined && size <= 64);
  const style = { ...size, ...qspStyle(node, palette) };
  const fillsFrame = style.width === "100%" && style.height === "100%";
  return (
    <img
      src={src}
      width={width}
      height={height}
      style={style}
      title={title}
      alt={
        link && !link.textContent.trim()
          ? imageLabel(node)
          : (node.getAttribute("alt") ?? title ?? "Game illustration")
      }
      className={
        small || fillsFrame
          ? "inline-block max-w-full object-contain align-middle"
          : "mx-auto my-5 max-h-[60vh] max-w-full rounded-lg border border-border/50 object-contain shadow-sm"
      }
    />
  );
}
