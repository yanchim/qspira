import { useState } from "react";

import { QspDialog } from "@/components/qsp-dialog";
import { QspGamePicker } from "@/components/qsp-game-picker";
import { QspImagePreview } from "@/components/qsp-image-preview";
import { QspSaveManager } from "@/components/qsp-saves/qsp-save-manager";
import { useSaveLocation } from "@/components/qsp-saves/use-save-location";
import { QspScrollArea } from "@/components/qsp-scroll-area";
import { QspToolbar } from "@/components/qsp-toolbar";
import { QspWorkspace } from "@/components/qsp-workspace";
import { useSoundSettings } from "@/components/sound-settings-provider";
import { Card } from "@/components/ui/card";
import { useQspPlayer, type QspPlayer } from "@/hooks/use-qsp-player";
import { useUpdateCheck } from "@/hooks/use-update-check";
import type { QspSaveSession } from "@/lib/qsp-save-session";
import type { WorkspaceWindowId } from "@/lib/qsp-workspace-model";
import {
  readHiddenWorkspaceWindows,
  saveHiddenWorkspaceWindows,
} from "@/lib/qsp-workspace-preferences";

function App() {
  useUpdateCheck();
  const { gameAudioMuted } = useSoundSettings();
  const { session, engine, screen, commands, selection, prompts } = useQspPlayer(gameAudioMuted);
  const [hiddenWindows, setHiddenWindows] = useState(readHiddenWorkspaceWindows);
  const { saveSession, fileName, engineVersion } = session;
  const { dialog, saveManagers, closeSaveManager } = prompts;
  const { pendingSelection } = selection;
  const { previewSrc, close } = screen.sceneView;

  function setWindowVisible(id: WorkspaceWindowId, visible: boolean) {
    const next = visible ? hiddenWindows.filter((window) => window !== id) : [...hiddenWindows, id];
    setHiddenWindows(next);
    saveHiddenWorkspaceWindows(next);
  }

  return (
    <main className="player flex h-dvh min-h-[480px] flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">Qspira</h1>
      <QspToolbar
        session={session}
        engine={engine}
        selection={selection}
        openSaveManager={prompts.openSaveManager}
        hiddenWindows={hiddenWindows}
        setWindowVisible={setWindowVisible}
      />

      <QspScrollArea
        render={<Card />}
        className="m-3 min-h-0 flex-1 gap-0 py-0 lg:m-4"
        label="Player workspace"
        viewportClassName="[&>*]:min-h-full lg:[&>*]:h-full"
      >
        <QspWorkspace
          session={session}
          screen={screen}
          commands={commands}
          hiddenWindows={hiddenWindows}
        />
      </QspScrollArea>
      {previewSrc && (
        <QspImagePreview src={previewSrc} onClose={close} suspended={prompts.blocked} />
      )}
      {saveSession && saveManagers.length > 0 && (
        <SaveDialogs
          key={saveSession.desktopPath ?? saveSession.game}
          saveSession={saveSession}
          gameName={`${fileName} · QSP ${engineVersion}`}
          saveManagers={saveManagers}
          closeSaveManager={closeSaveManager}
        />
      )}
      {dialog && (
        <QspDialog
          key={dialog.id}
          request={dialog}
          onResolve={(value) => prompts.resolveDialog(dialog.id, value)}
          modPicker={prompts.modPicker}
          markup={{
            palette: screen.palette,
            compatibility: screen.compatibility,
            resolveResource: screen.resolveResource,
            resourcePaths: screen.resourcePaths,
            execute: prompts.executeMessageLink,
          }}
        />
      )}
      {pendingSelection && (
        <QspGamePicker
          selection={pendingSelection}
          onCancel={() => selection.setPendingGame(null)}
          onChooseFolder={() => selection.resourcesPickerRef.current?.click()}
          onChooseGame={selection.chooseFolderGame}
        />
      )}
    </main>
  );
}

type SaveDialogsProps = Pick<QspPlayer["prompts"], "saveManagers" | "closeSaveManager"> & {
  saveSession: QspSaveSession;
  gameName: string;
};

function SaveDialogs({ saveSession, gameName, saveManagers, closeSaveManager }: SaveDialogsProps) {
  const saveLocation = useSaveLocation(saveSession.desktopPath);
  return saveManagers.map((request, index) => (
    <QspSaveManager
      key={request.id}
      open={index === saveManagers.length - 1}
      game={saveSession.game}
      gameName={gameName}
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
