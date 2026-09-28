import { Music2, Video, Volume2, VolumeX } from "lucide-react";

import { useSoundSettings } from "@/components/sound-settings-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SoundSettings() {
  const { gameAudioMuted, videoMuted, setGameAudioMuted, setVideoMuted } = useSoundSettings();
  const Icon = gameAudioMuted && videoMuted === true ? VolumeX : Volume2;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Sound settings"
            title="Sound settings"
          />
        }
      >
        <Icon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sound</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={!gameAudioMuted}
            onCheckedChange={(checked) => setGameAudioMuted(!checked)}
          >
            <Music2 />
            Game audio
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={videoMuted !== true}
            onCheckedChange={(checked) => setVideoMuted(!checked)}
          >
            <Video />
            Video audio
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
