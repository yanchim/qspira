import { VideoOff } from "lucide-react";
import { createElement, useState, type CSSProperties } from "react";

import { useSoundSettings } from "@/components/sound-settings-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { readQspVideoSources } from "@/lib/qsp-video-sources";

import { mediaSize } from "./qsp-style";

export function renderQspVideo(
  node: Element,
  key: number,
  resolveResource: (path: string) => string | undefined,
) {
  const files = readQspVideoSources(node);
  const resolved = files.flatMap(({ path, type, media }) => {
    const src = resolveResource(path);
    return src ? [{ src, type, media }] : [];
  });
  const direct = node.hasAttribute("src");
  const path = files
    .map((file) => file.path)
    .filter(Boolean)
    .join(", ");
  return createElement(QspVideo, {
    key: JSON.stringify([key, path, resolved]),
    src: direct ? resolved[0]?.src : undefined,
    sources: direct ? [] : resolved,
    path,
    size: mediaSize(node),
    autoplay: node.hasAttribute("autoplay"),
    muted: node.hasAttribute("muted"),
    loop: node.hasAttribute("loop"),
  });
}

// Game-provided videos have no caption tracks.
// oxlint-disable jsx-a11y/media-has-caption
export function QspVideo({
  src,
  sources,
  size,
  path,
  autoplay,
  muted: gameMuted = false,
  loop,
}: {
  src?: string;
  size?: CSSProperties;
  sources: { src: string; type?: string; media?: string }[];
  path: string;
  autoplay: boolean;
  muted?: boolean;
  loop: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const { videoMuted, setVideoMuted } = useSoundSettings();
  const muted = videoMuted ?? gameMuted;
  if ((!src && !sources.length) || failed) {
    return (
      <Alert className="my-4">
        <VideoOff />
        <AlertTitle>{failed ? "Video cannot be played" : "Video file not found"}</AlertTitle>
        <AlertDescription>
          {failed
            ? "The video could not be loaded or its format is unsupported."
            : path
              ? `Select the game's resource folder to load ${path}.`
              : "The game did not specify a video file."}
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <video
      style={{ width: size?.height ? "auto" : "100%", ...size }}
      className="mx-auto my-5 max-h-[65vh] max-w-full rounded-lg border border-border bg-black object-contain"
      src={src}
      autoPlay={autoplay}
      muted={muted}
      loop={loop}
      playsInline
      controls
      preload="metadata"
      onVolumeChange={(event) => {
        if (event.currentTarget.muted !== muted) setVideoMuted(event.currentTarget.muted);
      }}
      onError={(event) => {
        if (event.target !== event.currentTarget) return;
        const error = event.currentTarget.error;
        if (error && error.code === error.MEDIA_ERR_ABORTED) return;
        setFailed(true);
      }}
    >
      {sources.map((source, index) => (
        <source
          key={index}
          {...source}
          onError={index === sources.length - 1 ? () => setFailed(true) : undefined}
        />
      ))}
    </video>
  );
}
// oxlint-enable jsx-a11y/media-has-caption
