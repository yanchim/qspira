import { useEffect, useRef, useState } from "react";

import { desktop } from "@/lib/desktop";
import { LatestRequest } from "@/lib/latest-request";
import { notify } from "@/lib/notifications";
import { nativeFolder, nativeGame } from "@/lib/qsp-game-files";
import type { QspGameSource } from "@/lib/qsp-player-runtime";
import type { ResourceFolder } from "@/lib/qsp-resources";
import type { QspSaveSession } from "@/lib/qsp-save-session";

export type BrowserGameSelection =
  | { kind: "resources"; game: File }
  | { kind: "game"; games: File[]; folder: ResourceFolder };

export function useQspGameSelection({
  canFindGame,
  open,
  replaceResources,
  getSaveSession,
}: {
  canFindGame: boolean;
  open: (game: QspGameSource) => Promise<void>;
  replaceResources: (folder: ResourceFolder) => void;
  getSaveSession: () => QspSaveSession | undefined;
}) {
  const [pendingSelection, setPendingSelection] = useState<BrowserGameSelection | null>(null);
  const selection = useRef(new LatestRequest());
  const resourcesPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const requests = selection.current;
    return () => requests.cancel();
  }, []);

  async function pickNativeQspFile() {
    const api = desktop;
    if (!api) return;
    const current = selection.current.start();
    try {
      const picked = await api.pickQspFile();
      if (!picked) return;
      const game = nativeGame(api, picked);
      if (!current()) {
        game.folder.release?.();
        game.release?.();
        return;
      }
      await open(game);
    } catch (error) {
      if (current()) notify("error", "Could not open game", String(error));
    }
  }

  async function pickNativeResources() {
    const api = desktop;
    if (!api) return;
    const selected = selection.current.start();
    const saves = getSaveSession();
    const current = () => selected() && getSaveSession() === saves;
    try {
      const picked = await api.pickResourceFolder();
      if (!picked) return;
      const folder = nativeFolder(api, picked);
      if (current()) {
        replaceResources(folder);
        notify("success", "Resources loaded");
      } else folder.release?.();
    } catch (error) {
      if (current()) notify("error", "Could not open resource folder", String(error));
    }
  }

  function setPendingGame(game: File | null) {
    setPendingSelection(game ? { kind: "resources", game } : null);
  }

  function openBrowserGame(game: File, folder: ResourceFolder) {
    setPendingSelection(null);
    if (!/\.qsp$/i.test(game.name)) {
      notify("error", "Could not open game", "Choose a .qsp game file.");
      return;
    }
    return open({ name: game.name, read: () => game.arrayBuffer(), folder });
  }

  function chooseFolderGame(game: File) {
    if (pendingSelection?.kind === "game") return openBrowserGame(game, pendingSelection.folder);
  }

  function chooseStoryFolder(files: FileList) {
    const selected = pendingSelection?.kind === "resources" ? pendingSelection.game : undefined;
    const findGame = !selected && canFindGame;
    const games: File[] = [];
    const entries = Array.from(files, (file): [string, File] => {
      const relative = file.webkitRelativePath || file.name;
      const path = relative.slice(relative.indexOf("/") + 1);
      if (findGame && !path.includes("/") && /\.qsp$/i.test(file.name)) games.push(file);
      return [path, file];
    });
    const folder = { entries };
    if (selected) return openBrowserGame(selected, folder);
    if (games.length === 1) return openBrowserGame(games[0], folder);
    if (games.length > 1) {
      setPendingSelection({
        kind: "game",
        games: games.sort((a, b) => a.name.localeCompare(b.name)),
        folder,
      });
      return;
    }
    replaceResources(folder);
    if (findGame) {
      notify("warning", "No game found", "No .qsp file found in this folder. Choose a game file.");
    } else notify("success", "Resources loaded");
  }

  return {
    pendingSelection,
    setPendingGame,
    chooseFolderGame,
    resourcesPickerRef,
    pickNativeQspFile,
    pickNativeResources,
    chooseStoryFolder,
  };
}
