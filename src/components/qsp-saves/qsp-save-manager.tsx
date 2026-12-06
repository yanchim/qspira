import { useEffect, useId, useRef, useState } from "react";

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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { desktop } from "@/lib/desktop";

import { QspSaveConfirmation } from "./qsp-save-confirmation";
import { QspSaveList } from "./qsp-save-list";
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
  } = useSaveManager(props);
  const title = useRef<HTMLHeadingElement>(null);
  const confirmationTrigger = useRef<HTMLElement>(null);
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
        {error && !confirmation && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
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
              <Button disabled={busy || loading || !name.trim()} type="submit">
                Save
              </Button>
            </FieldGroup>
          </form>
        )}
        <QspSaveList
          entries={entries}
          loading={loading}
          listFailed={listFailed}
          busy={busy}
          mode={mode}
          fromOtherBuild={source !== props.game}
          onSelect={(name, trigger) => {
            if (mode === "save") {
              confirmationTrigger.current = trigger;
              selectOverwrite(name);
            } else void load(name);
          }}
          onExport={download}
          onDelete={(entry, trigger) => {
            confirmationTrigger.current = trigger;
            selectDelete(entry);
          }}
          onRetry={retry}
        />
        <Button
          variant="outline"
          disabled={busy || loading || source !== props.game}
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
