import { cn } from "cn";
import { FolderOpen, FolderTree } from "lucide-react";
import type { RefObject } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";

export function QspFileControls({
  pickNativeQspFile,
  pickNativeResources,
  resourcesPickerRef,
  chooseStoryFolder,
  setPendingGame,
}: {
  pickNativeQspFile: () => Promise<void>;
  pickNativeResources: () => Promise<void>;
  resourcesPickerRef: RefObject<HTMLInputElement | null>;
  chooseStoryFolder: (files: FileList) => void;
  setPendingGame: (file: File) => void;
}) {
  return (
    <>
      {desktop ? (
        <Button
          size="sm"
          aria-label="Open Game"
          aria-keyshortcuts="O Control+O Meta+O"
          title="Open Game (O)"
          onClick={() => void pickNativeQspFile()}
        >
          <FolderOpen aria-hidden="true" data-icon="inline-start" /> Open
        </Button>
      ) : (
        <label
          className={cn(
            buttonVariants({ size: "sm" }),
            "relative cursor-pointer overflow-hidden has-focus-visible:border-ring has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
          )}
          title="Open Game (O)"
        >
          <FolderOpen aria-hidden="true" data-icon="inline-start" />
          Open
          <input
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            type="file"
            accept=".qsp"
            aria-label="Open Game"
            aria-keyshortcuts="O"
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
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
          if (desktop) void pickNativeResources();
          else resourcesPickerRef.current?.click();
        }}
      >
        <FolderTree aria-hidden="true" data-icon="inline-start" />
        <span className={cn(desktop && "@max-[44rem]:sr-only")}>Resource</span>
      </Button>
      {!desktop && (
        <input
          ref={resourcesPickerRef}
          webkitdirectory=""
          className="hidden"
          type="file"
          multiple
          onChange={(event) => {
            const input = event.currentTarget;
            if (input.files?.length) chooseStoryFolder(input.files);
            input.value = "";
          }}
        />
      )}
    </>
  );
}
