import { FolderOpen, FolderTree, RotateCcwClock, Save } from "lucide-react";
import type { RefObject } from "react";

import { QspEnginePicker } from "@/components/qsp-engine-picker";
import { SoundSettings } from "@/components/sound-settings";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";
import type { EnginePreference } from "@/lib/qsp-engine/contracts";
import type { SaveMode } from "@/lib/qsp-save-session";
const native = Boolean(desktop);
type Props = {
  enginePreference: EnginePreference;
  setEnginePreference: (value: EnginePreference) => void;
  busy: boolean;
  fileName: string;
  engineVersion: string;
  status: string;
  resourcesLoaded: boolean;
  gameReady: boolean;
  manualSaveDisabled: boolean;
  pickNativeQspFile: () => Promise<void>;
  pickNativeResources: () => Promise<void>;
  resourcesPickerRef: RefObject<HTMLInputElement | null>;
  chooseStoryFolder: (files: FileList) => void;
  setPendingGame: (file: File) => void;
  setStatus: (text: string) => void;
  openSaveManager: (mode: SaveMode) => void;
};
export function QspToolbar({
  enginePreference,
  setEnginePreference,
  busy,
  fileName,
  engineVersion,
  status,
  resourcesLoaded,
  manualSaveDisabled,
  gameReady,
  pickNativeQspFile,
  pickNativeResources,
  resourcesPickerRef,
  chooseStoryFolder,
  setPendingGame,
  setStatus,
  openSaveManager,
}: Props) {
  return (
    <header
      aria-label="Player toolbar"
      className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-card/90 px-3 py-2 md:px-4"
    >
      {fileName && (
        <Badge variant="outline" className="max-w-40 truncate" title={fileName}>
          {fileName}
        </Badge>
      )}
      <output
        className="min-w-0 flex-1 basis-24 truncate text-xs text-muted-foreground"
        title={[
          status,
          engineVersion && `QSP ${engineVersion}`,
          resourcesLoaded && "Resources loaded",
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {status}
      </output>
      <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
        {native ? (
          <Button
            size="sm"
            aria-label="Open Game"
            title="Open Game"
            onClick={() => void pickNativeQspFile()}
          >
            <FolderOpen aria-hidden="true" data-icon="inline-start" /> Open
          </Button>
        ) : (
          <label
            className={`${buttonVariants({ variant: "default", size: "sm" })} relative cursor-pointer overflow-hidden`}
            title="Open Game"
          >
            <FolderOpen aria-hidden="true" data-icon="inline-start" />
            Open
            <input
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              type="file"
              accept=".qsp"
              aria-label="Open Game"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                const input = event.currentTarget;
                if (file) {
                  setPendingGame(file);
                  setStatus(`Select the resource folder for ${file.name}.`);
                }
                input.value = "";
              }}
            />
          </label>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-label="Resource folder"
          title="Choose a resource folder"
          onClick={() => {
            if (native) void pickNativeResources();
            else resourcesPickerRef.current?.click();
          }}
        >
          <FolderTree aria-hidden="true" data-icon="inline-start" /> Resource
        </Button>
        {!native && (
          <input
            ref={resourcesPickerRef}
            webkitdirectory=""
            className="hidden"
            type="file"
            multiple
            onChange={(event) => {
              if (event.currentTarget.files?.length) chooseStoryFolder(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
        )}
        <Button
          variant="outline"
          size="sm"
          aria-haspopup="dialog"
          title={
            manualSaveDisabled ? "Manual saving is disabled by the game." : "Save current progress"
          }
          disabled={!gameReady || busy || manualSaveDisabled}
          onClick={() => openSaveManager("save")}
        >
          <Save aria-hidden="true" data-icon="inline-start" /> Save
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-haspopup="dialog"
          title="Load saved progress"
          disabled={!gameReady || busy}
          onClick={() => openSaveManager("load")}
        >
          <RotateCcwClock aria-hidden="true" data-icon="inline-start" /> Load
        </Button>
        <QspEnginePicker
          value={enginePreference}
          engineVersion={engineVersion}
          onChange={setEnginePreference}
        />
        <SoundSettings />
        <ThemeToggle />
      </div>
    </header>
  );
}
