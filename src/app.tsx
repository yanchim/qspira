import { FolderTree } from "lucide-react";

import { QspDialog } from "@/components/qsp-dialog";
import { QspSaveManager } from "@/components/qsp-saves/qsp-save-manager";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { QspToolbar } from "@/components/qsp-toolbar";
import { QspWorkspace } from "@/components/qsp-workspace";
import { useSoundSettings } from "@/components/sound-settings-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useQspPlayer } from "@/hooks/use-qsp-player";
import { desktop } from "@/lib/desktop";

const native = Boolean(desktop);

function App() {
  const { gameAudioMuted } = useSoundSettings();
  const player = useQspPlayer(gameAudioMuted);
  const {
    enginePreference,
    setEnginePreference,
    busy,
    fileName,
    engineVersion,
    status,
    resourcePaths,
    gameReady,
    dialog,
    pendingGame,
    saveSession,
    saveManagers,
    resourcesPickerRef,
    resolveDialog,
    pickNativeQspFile,
    pickNativeResources,
    chooseStoryFolder,
    openSaveManager,
    closeSaveManager,
    setPendingGame,
    setStatus,
  } = player;

  return (
    <main className="player flex h-dvh min-h-[480px] flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">Qspira</h1>
      <QspToolbar
        {...{
          enginePreference,
          setEnginePreference,
          busy,
          fileName,
          engineVersion,
          status,
          resourcesLoaded: resourcePaths.size > 0,
          manualSaveDisabled: player.manualSaveDisabled,
          gameReady,
          pickNativeQspFile,
          pickNativeResources,
          resourcesPickerRef,
          chooseStoryFolder,
          setPendingGame,
          setStatus,
          openSaveManager,
        }}
      />

      <ScrollArea
        render={<Card />}
        className="m-3 min-h-0 flex-1 gap-0 py-0 lg:m-4"
        viewportProps={{ "aria-label": "Player workspace", className: "[&>*]:min-h-full" }}
      >
        {fileName ? (
          <QspWorkspace player={player} />
        ) : (
          <QspStory empty>
            <QspStoryEmpty
              title="No story open"
              description="Choose a .qsp file to start reading."
            />
          </QspStory>
        )}
      </ScrollArea>
      {saveSession &&
        saveManagers.map((request, index) => (
          <QspSaveManager
            key={request.id}
            open={index === saveManagers.length - 1}
            game={saveSession.game}
            fileName={fileName}
            gameName={`${fileName} · QSP ${engineVersion}`}
            mode={request.mode}
            onSave={(name, overwrite) => saveSession.save(name, overwrite)}
            onLoad={(save, fromOtherBuild) => saveSession.load(save, fromOtherBuild)}
            onClose={() => closeSaveManager(request)}
          />
        ))}
      {dialog && (
        <QspDialog
          key={dialog.id}
          request={dialog}
          onResolve={resolveDialog}
          markup={{
            palette: player.palette,
            compatibility: player.compatibility,
            resolveResource: player.resolveResource,
            execute: player.executeMessageLink,
          }}
        />
      )}
      {!native && pendingGame && (
        <Dialog open onOpenChange={(open) => !open && setPendingGame(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Choose a resource folder</DialogTitle>
              <DialogDescription>
                Select the folder containing {pendingGame.name}. The story will start after its
                resources are loaded.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPendingGame(null)}>
                Cancel
              </Button>
              <Button onClick={() => resourcesPickerRef.current?.click()}>
                <FolderTree /> Choose folder
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </main>
  );
}

export default App;
