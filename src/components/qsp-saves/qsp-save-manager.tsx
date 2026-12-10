import { useId, useRef } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { QspSaveConfirmation } from "./qsp-save-confirmation";
import { QspSaveList } from "./qsp-save-list";
import { useSaveManager, type SaveManagerProps } from "./use-save-manager";

export function QspSaveManager(props: SaveManagerProps & { open: boolean; notice?: string }) {
  const { gameName, mode, onClose, storage, notice } = props;
  const {
    entries,
    name,
    changeName,
    error,
    busy,
    loading,
    listFailed,
    confirmation,
    selectOverwrite,
    selectDelete,
    cancelConfirmation,
    confirm,
    retry,
    save,
    importFile,
    load,
    download,
    chooseFolder,
    useAppStorage,
  } = useSaveManager(props);
  const title = useRef<HTMLHeadingElement>(null);
  const confirmationTrigger = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const nameId = useId();

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1}>
            {mode === "save" ? "Save game" : "Load game"}
          </DialogTitle>
          <DialogDescription>{gameName}</DialogDescription>
          <p aria-live="polite" className="text-sm wrap-anywhere text-muted-foreground">
            Save location: <span className="select-text">{storage.detail}</span>
          </p>
        </DialogHeader>
        {storage.desktop && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  disabled={busy}
                />
              }
            >
              Change save location
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => void chooseFolder()}>
                  Choose folder…
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!storage.folder} onClick={() => void useAppStorage()}>
                  Default
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {(error || notice) && !confirmation && (
          <Alert variant={error ? "destructive" : "default"}>
            <AlertDescription className="wrap-anywhere whitespace-pre-wrap select-text">
              {error || notice}
            </AlertDescription>
          </Alert>
        )}
        {mode === "save" && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const focused = document.activeElement;
              confirmationTrigger.current =
                focused instanceof HTMLElement && event.currentTarget.contains(focused)
                  ? focused
                  : (event.nativeEvent as SubmitEvent).submitter;
              void save();
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={nameId}>Save name</FieldLabel>
                <Input
                  id={nameId}
                  value={name}
                  disabled={busy}
                  onChange={(event) => {
                    changeName(event.target.value);
                  }}
                />
              </Field>
              <Button disabled={busy || loading || !storage.store || !name.trim()} type="submit">
                Save
              </Button>
            </FieldGroup>
          </form>
        )}
        <QspSaveList
          key={JSON.stringify([props.game, storage.folder])}
          entries={entries}
          loading={loading}
          listFailed={listFailed}
          busy={busy}
          mode={mode}
          onSelect={(name, trigger) => {
            if (mode === "save") {
              confirmationTrigger.current = trigger;
              selectOverwrite(name);
            } else void load(name);
          }}
          onExport={download}
          onDelete={(names, trigger) => {
            confirmationTrigger.current = trigger;
            selectDelete(names);
          }}
          onRetry={retry}
        />
        <Button
          variant="outline"
          disabled={busy || loading || !storage.store}
          onClick={(event) => {
            confirmationTrigger.current = event.currentTarget;
            picker.current?.click();
          }}
        >
          Import save
        </Button>
        <input
          ref={picker}
          className="hidden"
          type="file"
          accept=".sav,.qsp-save"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void importFile(file);
          }}
        />
        {props.open && confirmation && (
          <QspSaveConfirmation
            confirmation={confirmation}
            busy={busy}
            error={error}
            fileStorage={Boolean(storage.folder)}
            onClose={cancelConfirmation}
            onConfirm={confirm}
            finalFocus={(deleted) =>
              !deleted && confirmationTrigger.current?.isConnected
                ? confirmationTrigger.current
                : title.current
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
