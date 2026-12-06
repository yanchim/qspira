import { cn } from "cn";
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
  openSaveManager,
}: Props) {
  return (
    <header
      aria-label="Player toolbar"
      className={cn(
        "shrink-0 border-b border-border",
        desktop?.setTitleBarColors ? "bg-card text-card-foreground" : "bg-card/90",
        native && "select-none [app-region:drag]",
      )}
    >
      <div
        className={cn(
          "@container flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 md:px-4",
          native &&
            "ml-[env(titlebar-area-x,0px)] min-h-[max(2.75rem,env(titlebar-area-height,0px))] w-[env(titlebar-area-width,100%)] py-1",
        )}
      >
        {fileName && (
          <Badge
            variant="outline"
            className={cn("max-w-40", native && "[app-region:no-drag] @max-[44rem]:max-w-24")}
            title={fileName}
          >
            <span className="truncate">{fileName}</span>
          </Badge>
        )}
        <output
          className={cn(
            "min-w-0 flex-1 basis-24 text-xs text-muted-foreground",
            native && "min-w-8 basis-0 pr-8",
          )}
        >
          <span
            className={cn("block truncate", native && "w-fit max-w-full [app-region:no-drag]")}
            title={[
              status,
              engineVersion && `QSP ${engineVersion}`,
              resourcesLoaded && "Resources loaded",
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {status}
          </span>
        </output>
        <div
          className={cn(
            "ml-auto flex max-w-full flex-wrap items-center gap-2",
            native && "[app-region:no-drag]",
          )}
        >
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
                  if (file) setPendingGame(file);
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
            <FolderTree aria-hidden="true" data-icon="inline-start" />
            <span className={cn(native && "@max-[44rem]:sr-only")}>Resource</span>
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
              manualSaveDisabled
                ? "Manual saving is disabled by the game."
                : "Save current progress"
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
      </div>
    </header>
  );
}
