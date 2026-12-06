export type Position = readonly [number, number];
export const center: Position = [0.5, 0.5];

export type ResizeEdge = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
type Box = { left: number; top: number; width: number; height: number };
export type PreviewBounds = {
  box: Box;
  imageWidth: number;
  naturalWidth: number;
  ratio: number;
  padding: number;
  minSide: number;
};

export function fraction(distance: number, available: number) {
  return available > 0 ? Math.max(0, Math.min(1, distance / available)) : 0.5;
}

export function resizePreview(
  start: PreviewBounds,
  frame: Box,
  anchor: Position,
  requested: number,
) {
  const { box, ratio, padding, minSide, imageWidth } = start;
  // The opposite corner stays fixed. Along an untouched axis, keep the center
  // until the viewport edge requires the preview to slide.
  const fixedX = box.left - frame.left + anchor[0] * box.width;
  const fixedY = box.top - frame.top + anchor[1] * box.height;
  const available = (size: number, fixed: number, point: number) =>
    point === 0 ? size - fixed : point === 1 ? fixed : size;
  const maxWidth = Math.min(
    available(frame.width, fixedX, anchor[0]) - padding,
    (available(frame.height, fixedY, anchor[1]) - padding) * ratio,
  );
  // Small source images can grow from their natural size without a jump.
  const minWidth = Math.min(imageWidth, start.naturalWidth, 72, 72 * ratio);
  const width = Math.max(1, Math.min(maxWidth, Math.max(minWidth, requested)));
  const outerWidth = Math.max(minSide, width + padding);
  const outerHeight = Math.max(minSide, width / ratio + padding);
  const position: Position = [
    fraction(fixedX - anchor[0] * outerWidth, frame.width - outerWidth),
    fraction(fixedY - anchor[1] * outerHeight, frame.height - outerHeight),
  ];
  return { width, position };
}

export function resizeFromEdge(
  start: PreviewBounds,
  frame: Box,
  edge: ResizeEdge,
  dx: number,
  dy: number,
) {
  const horizontal = Number(edge.includes("e")) - Number(edge.includes("w"));
  const vertical = Number(edge.includes("s")) - Number(edge.includes("n"));
  // Project the pointer displacement onto the image diagonal for corner drags.
  const slope = vertical / start.ratio;
  const delta = (horizontal * dx + slope * dy) / (horizontal ** 2 + slope ** 2);
  return resizePreview(
    start,
    frame,
    [(1 - horizontal) / 2, (1 - vertical) / 2],
    start.imageWidth + delta,
  );
}
