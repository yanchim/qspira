import { useState } from "react";

import { QspDialog } from "@/components/qsp-dialog";
import { QspGamePicker } from "@/components/qsp-game-picker";
import { QspImagePreview } from "@/components/qsp-image-preview";
import { QspSaveManager } from "@/components/qsp-saves/qsp-save-manager";
import { useSaveLocation } from "@/components/qsp-saves/use-save-location";
import { QspScrollArea } from "@/components/qsp-scroll-area";
import { QspStory, QspStoryEmpty } from "@/components/qsp-story";
import { QspToolbar } from "@/components/qsp-toolbar";
import { QspWorkspace } from "@/components/qsp-workspace";
import { useSoundSettings } from "@/components/sound-settings-provider";
import { Card } from "@/components/ui/card";
import { useQspPlayer } from "@/hooks/use-qsp-player";
import { useUpdateCheck } from "@/hooks/use-update-check";
import type { WorkspaceWindowId } from "@/lib/qsp-workspace-model";
import {
  readHiddenWorkspaceWindows,
  saveHiddenWorkspaceWindows,
} from "@/lib/qsp-workspace-preferences";

function App() {
  useUpdateCheck();
  const { gameAudioMuted } = useSoundSettings();
  const player = useQspPlayer(gameAudioMuted);
  const [hiddenWindows, setHiddenWindows] = useState(readHiddenWorkspaceWindows);
  const {
    enginePreference,
    setEnginePreference,
    busy,
    fileName,
    engineVersion,
    resourcePaths,
    gameReady,
    dialog,
    pendingSelection,
    saveSession,
    saveManagers,
    resourcesPickerRef,
    resolveDialog,
    pickNativeQspFile,
    pickNativeResources,
    chooseStoryFolder,
    openSaveManager,
    setPendingGame,
  } = player;
  const { inlineImage, previewSrc } = player.sceneView;

  function setWindowVisible(id: WorkspaceWindowId, visible: boolean) {
    const next = visible ? hiddenWindows.filter((window) => window !== id) : [...hiddenWindows, id];
    setHiddenWindows(next);
    saveHiddenWorkspaceWindows(next);
  }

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
          manualSaveDisabled: player.manualSaveDisabled,
          gameReady,
          pickNativeQspFile,
          pickNativeResources,
          resourcesPickerRef,
          chooseStoryFolder,
          setPendingGame,
          openSaveManager,
          hiddenWindows,
          setWindowVisible,
        }}
      />

      <QspScrollArea
        render={<Card />}
        className="m-3 min-h-0 flex-1 gap-0 py-0 lg:m-4"
        label="Player workspace"
        viewportClassName="[&>*]:min-h-full lg:[&>*]:h-full"
      >
        {fileName ? (
          <QspWorkspace player={player} inlineImage={inlineImage} hiddenWindows={hiddenWindows} />
        ) : (
          <QspStory empty>
            <QspStoryEmpty
              title="No story open"
              description="Choose a .qsp file to start reading."
            />
          </QspStory>
        )}
      </QspScrollArea>
      {previewSrc && (
        <QspImagePreview
          src={previewSrc}
          onClose={player.closeView}
          suspended={Boolean(dialog || saveManagers.length || pendingSelection)}
        />
      )}
      {saveSession && saveManagers.length > 0 && (
        <SaveDialogs key={saveSession.desktopPath ?? saveSession.game} player={player} />
      )}
      {dialog && (
        <QspDialog
          key={dialog.id}
          request={dialog}
          onResolve={(value) => resolveDialog(dialog.id, value)}
          modPicker={player.modPicker}
          markup={{
            palette: player.palette,
            compatibility: player.compatibility,
            resolveResource: player.resolveResource,
            resourcePaths,
            execute: player.executeMessageLink,
          }}
        />
      )}
      {pendingSelection && (
        <QspGamePicker
          selection={pendingSelection}
          onCancel={() => setPendingGame(null)}
          onChooseFolder={() => resourcesPickerRef.current?.click()}
          onChooseGame={player.chooseFolderGame}
        />
      )}
    </main>
  );
}

function SaveDialogs({ player }: { player: ReturnType<typeof useQspPlayer> }) {
  const { saveSession, saveManagers, fileName, engineVersion, closeSaveManager } = player;
  const saveLocation = useSaveLocation(saveSession?.desktopPath);
  if (!saveSession) return null;
  return saveManagers.map((request, index) => (
    <QspSaveManager
      key={request.id}
      open={index === saveManagers.length - 1}
      game={saveSession.game}
      gameName={`${fileName} · QSP ${engineVersion}`}
      mode={request.mode}
      notice={request.notice}
      storage={saveLocation}
      onSave={(name, overwrite, store) => saveSession.save(name, overwrite, store)}
      onLoad={(save) => saveSession.load(save)}
      onClose={() => closeSaveManager(request)}
    />
  ));
}

export default App;
