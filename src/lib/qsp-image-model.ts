import { genericCompatibility, type QspCompatibility } from "./qsp-compatibility/index.ts";
import { readQspExec } from "./qsp-markup.ts";

export function imageFileLabel(path: string): string {
  return (
    path
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim() || "Image"
  );
}

export function imageLabel(image: Element): string {
  const link = image.closest("a");
  return (
    image.getAttribute("alt")?.trim() ||
    image.getAttribute("title")?.trim() ||
    link?.getAttribute("aria-label")?.trim() ||
    link?.getAttribute("title")?.trim() ||
    imageFileLabel(image.getAttribute("src") ?? "")
  );
}
export function imageDimension(node: Element, name: string): number | undefined {
  const value = node.getAttribute(name)?.trim() ?? "";
  if (!/^\d+(?:px)?$/i.test(value)) return undefined;
  const number = Number.parseInt(value, 10);
  return number > 0 && number <= 4000 ? number : undefined;
}

/** Large image-only QSP links are selection targets, not inline status icons. */
export function isQspImageChoice(
  anchor: Element | null,
  compatibility: QspCompatibility = genericCompatibility,
): boolean {
  if (
    !anchor ||
    readQspExec(anchor.getAttribute("href")) === undefined ||
    anchor.textContent?.trim()
  )
    return false;
  const images = anchor.querySelectorAll("img");
  if (images.length !== 1 || !compatibility.isSelectionImage(images[0].getAttribute("src") ?? ""))
    return false;
  const sizes = [imageDimension(images[0], "width"), imageDimension(images[0], "height")].filter(
    (size): size is number => size !== undefined,
  );
  return sizes.length > 0 && sizes.every((size) => size > 64);
}
