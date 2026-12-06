import { FolderTree } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BrowserGameSelection } from "@/hooks/use-qsp-game-selection";

export function QspGamePicker({
  selection,
  onCancel,
  onChooseFolder,
  onChooseGame,
}: {
  selection: BrowserGameSelection;
  onCancel: () => void;
  onChooseFolder: () => void;
  onChooseGame: (game: File) => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {selection.kind === "game" ? "Choose a game" : "Choose a resource folder"}
          </DialogTitle>
          <DialogDescription>
            {selection.kind === "game"
              ? "This folder contains multiple QSP games."
              : `Select the folder containing ${selection.game.name}. The story will start after its resources are loaded.`}
          </DialogDescription>
        </DialogHeader>
        {selection.kind === "game" && (
          <div className="flex max-h-[50dvh] flex-col gap-2 overflow-y-auto">
            {selection.games.map((game) => (
              <Button
                key={game.name}
                variant="outline"
                className="h-auto justify-start break-all whitespace-normal"
                onClick={() => onChooseGame(game)}
              >
                {game.name}
              </Button>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {selection.kind === "resources" && (
            <Button onClick={onChooseFolder}>
              <FolderTree data-icon="inline-start" /> Choose folder
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
