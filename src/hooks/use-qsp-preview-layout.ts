import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import {
  center,
  fraction,
  resizeFromEdge,
  resizePreview,
  type Position,
  type PreviewBounds,
  type ResizeEdge,
} from "@/lib/qsp-preview-layout";

const arrowSteps = new Map<string, Position>([
  ["ArrowLeft", [-0.05, 0]],
  ["ArrowRight", [0.05, 0]],
  ["ArrowUp", [0, -0.05]],
  ["ArrowDown", [0, 0.05]],
]);

type Gesture = {
  id: number;
  x: number;
  y: number;
  box: Pick<DOMRect, "left" | "top">;
  resize?: { start: PreviewBounds; edge: ResizeEdge; src: string };
};

export function useQspPreviewLayout(src: string) {
  const frame = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [[x, y], setPosition] = useState<Position>(center);
  const [size, setSize] = useState<{
    src: string;
    width: number;
    ratio: number;
    padding: number;
  }>();

  function measure(): PreviewBounds | undefined {
    const img = image.current;
    if (!popup.current || !img?.complete || !img.naturalWidth || !img.naturalHeight) return;
    const style = getComputedStyle(popup.current);
    return {
      box: popup.current.getBoundingClientRect(),
      imageWidth: img.getBoundingClientRect().width,
      naturalWidth: img.naturalWidth,
      ratio: img.naturalWidth / img.naturalHeight,
      padding: parseFloat(style.paddingLeft) + parseFloat(style.paddingRight),
      minSide: parseFloat(style.minWidth),
    };
  }
  function applySize(start: PreviewBounds, result: ReturnType<typeof resizePreview>) {
    setSize({ src, width: result.width, ratio: start.ratio, padding: start.padding });
    setPosition(result.position);
  }
  function startDrag(event: PointerEvent, edge?: ResizeEdge) {
    if (event.button !== 0 || !event.isPrimary || gesture.current || !popup.current) return;
    const start = edge && measure();
    if (edge && !start) return;
    event.preventDefault();
    popup.current.focus({ preventScroll: true });
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      box: start?.box ?? popup.current.getBoundingClientRect(),
      resize: edge && start ? { edge, start, src } : undefined,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function drag(event: PointerEvent) {
    const grab = gesture.current;
    if (grab?.id !== event.pointerId || !popup.current || !frame.current) return;
    const bounds = frame.current.getBoundingClientRect();
    const dx = event.clientX - grab.x;
    const dy = event.clientY - grab.y;
    if (grab.resize) {
      const { start, edge } = grab.resize;
      if (grab.resize.src === src) applySize(start, resizeFromEdge(start, bounds, edge, dx, dy));
    } else {
      const rect = popup.current.getBoundingClientRect();
      setPosition([
        fraction(grab.box.left + dx - bounds.left, bounds.width - rect.width),
        fraction(grab.box.top + dy - bounds.top, bounds.height - rect.height),
      ]);
    }
  }
  function endDrag(event: PointerEvent) {
    if (gesture.current?.id === event.pointerId) gesture.current = null;
  }
  function moveByKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "+" || event.key === "-") {
      const start = measure();
      if (!start || !frame.current) return;
      event.preventDefault();
      applySize(
        start,
        resizePreview(
          start,
          frame.current.getBoundingClientRect(),
          center,
          start.imageWidth * (event.key === "+" ? 1.2 : 1 / 1.2),
        ),
      );
      return;
    }
    if (event.shiftKey) return;
    const step = arrowSteps.get(event.key);
    if (!step && event.key !== "Home") return;
    event.preventDefault();
    setPosition(([x, y]) => (step ? [fraction(x + step[0], 1), fraction(y + step[1], 1)] : center));
  }
  // Container units refit an already resized image when the viewport changes.
  const width =
    size?.src === src
      ? `min(${size.width}px, calc(100cqw - ${size.padding}px), calc((100cqh - ${size.padding}px) * ${size.ratio}))`
      : undefined;
  return {
    frame,
    popup,
    image,
    startDrag,
    drag,
    endDrag,
    moveByKey,
    position: { left: `${100 * x}%`, top: `${100 * y}%`, translate: `${-100 * x}% ${-100 * y}%` },
    width,
  };
}
