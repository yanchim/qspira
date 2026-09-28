import { useEffect, useId, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { desktop } from "@/lib/desktop";
import type { QspSaveInfo } from "@/lib/qsp-saves";

import { useSaveManager, type SaveManagerProps } from "./use-save-manager";

export function QspSaveManager(props: SaveManagerProps & { open: boolean }) {
  const { gameName, mode, onClose } = props;
  const {
    entries,
    builds,
    source,
    chooseBuild,
    name,
    changeName,
    error,
    busy,
    loading,
    listFailed,
    overwrite,
    selectOverwrite,
    cancelOverwrite,
    confirmOverwrite,
    retry,
    save,
    importFile,
    load,
    download,
    remove,
  } = useSaveManager(props);
  const [deleteTarget, setDeleteTarget] = useState<QspSaveInfo | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const [location, setLocation] = useState(() =>
    desktop
      ? { label: "Qspira app data", detail: "Loading folder…" }
      : { label: "This browser", detail: window.location.origin },
  );
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void desktop.getSaveDirectory().then(
      (path) => {
        if (!active) return;
        setLocation(
          path
            ? { label: "Qspira app data", detail: path }
            : { label: "This session only", detail: "Saves are kept until this session ends." },
        );
      },
      () => {
        if (active) setLocation({ label: "Qspira app data", detail: "Folder unavailable." });
      },
    );
    return () => {
      active = false;
    };
  }, []);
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
          <p className="text-sm text-muted-foreground">
            Save location: {location.label}
            <span className="block wrap-anywhere select-text">{location.detail}</span>
          </p>
        </DialogHeader>
        {mode === "load" && builds.length > 0 && (
          <Field>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" disabled={busy} />}>
                Game build · {source === props.game ? "Current" : source.slice(0, 12)}
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuRadioGroup value={source} onValueChange={chooseBuild}>
                  <DropdownMenuRadioItem value={props.game}>Current build</DropdownMenuRadioItem>
                  {builds.map((build) => (
                    <DropdownMenuRadioItem key={build.game} value={build.game}>
                      {build.fileName ?? "Unidentified game"} · {build.game.slice(0, 12)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {source !== props.game && (
              <p className="text-sm text-muted-foreground">
                Choose a save compatible with {props.fileName}. New saves belong to the current
                build.
              </p>
            )}
          </Field>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {mode === "save" && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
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
              <Button disabled={busy || loading || !name.trim()} type="submit">
                Save
              </Button>
            </FieldGroup>
          </form>
        )}
        {overwrite && (
          <Alert>
            <AlertDescription>
              Replace {overwrite.name}?
              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => void confirmOverwrite()}>
                  Replace save
                </Button>
                <Button variant="outline" disabled={busy} onClick={cancelOverwrite}>
                  Cancel
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
        <ScrollArea className="h-72 max-h-[40dvh]" viewportProps={{ "aria-label": "Saves" }}>
          <div className="flex flex-col gap-3 pr-3">
            {loading ? (
              <p>Loading saves…</p>
            ) : listFailed ? (
              <div className="flex flex-col gap-3">
                <p>The save list could not be loaded.</p>
                <Button variant="outline" onClick={retry}>
                  Retry
                </Button>
              </div>
            ) : entries.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No saves yet</EmptyTitle>
                  <EmptyDescription>
                    Save your progress or import an existing save file.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.name}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium break-all">{entry.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(entry.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {mode === "save" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          selectOverwrite(entry.name);
                        }}
                      >
                        Overwrite
                      </Button>
                    ) : (
                      <Button size="sm" disabled={busy} onClick={() => void load(entry.name)}>
                        {source === props.game ? "Load" : "Load in current build"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void download(entry.name)}
                    >
                      Export
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      aria-haspopup="dialog"
                      aria-label={`Delete ${entry.name}`}
                      disabled={busy}
                      onClick={(event) => {
                        deleteTrigger.current = event.currentTarget;
                        setDeleteTarget(entry);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
        <AlertDialog
          open={deleteTarget !== null}
          onOpenChange={(open) => {
            if (!open && !busy) setDeleteTarget(null);
          }}
        >
          <AlertDialogContent
            initialFocus={cancelDelete}
            finalFocus={() =>
              deleteTrigger.current?.isConnected ? deleteTrigger.current : title.current
            }
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Delete save?</AlertDialogTitle>
              <AlertDialogDescription className="wrap-anywhere">
                This will permanently delete {deleteTarget?.name} from Qspira.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel ref={cancelDelete} disabled={busy}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  if (!deleteTarget) return;
                  await remove(deleteTarget);
                  setDeleteTarget(null);
                }}
              >
                Delete save
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button
          variant="outline"
          disabled={busy || loading || source !== props.game}
          onClick={() => picker.current?.click()}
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
      </DialogContent>
    </Dialog>
  );
}
