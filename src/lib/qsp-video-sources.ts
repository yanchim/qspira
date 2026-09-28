type QspVideoSource = { path: string; type?: string; media?: string };

export function readQspVideoSources(video: Element): QspVideoSource[] {
  const src = video.getAttribute("src");
  if (src !== null) return [{ path: src }];

  return Array.from(video.querySelectorAll(":scope > source[src]"), (source) => ({
    path: source.getAttribute("src")!,
    type: source.getAttribute("type") || undefined,
    media: source.getAttribute("media") || undefined,
  }));
}
