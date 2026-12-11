import { VideoOff } from "lucide-react";
import { useState } from "react";

import { useSoundSettings } from "@/components/sound-settings-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

// Game-provided videos have no caption tracks.
// oxlint-disable jsx-a11y/media-has-caption
export function QspVideo({
  src,
  sources,
  path,
  autoplay,
  muted: gameMuted = false,
  loop,
}: {
  src?: string;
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
      className="mx-auto my-5 max-h-[65vh] w-full rounded-lg border border-border bg-black"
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
