import { useRef, useState } from "react";

import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import type { QspSaveInfo } from "@/shared/save-slots";

import type { SaveManagerProps } from "./use-save-manager";

type SaveListProps = {
  entries: QspSaveInfo[];
  loading: boolean;
  listFailed: boolean;
  busy: boolean;
  mode: SaveManagerProps["mode"];
  onSelect: (name: string, trigger: HTMLButtonElement) => void;
  onExport: (name: string) => Promise<void>;
  onDelete: (names: string[], trigger: HTMLButtonElement) => void;
  onRetry: () => void;
};

export function QspSaveList({
  entries,
  loading,
  listFailed,
  busy,
  mode,
  onSelect,
  onExport,
  onDelete,
  onRetry,
}: SaveListProps) {
  const [selection, setSelection] = useState<{ entries: QspSaveInfo[]; names: Set<string> }>();
  const firstSaveCheckbox = useRef<HTMLSpanElement>(null);
  const selected = selection?.entries === entries ? selection.names : undefined;
  const count = selected?.size ?? 0;
  const saving = mode === "save";
  const selectLabel = saving ? "Overwrite" : "Load";

  function toggleSave(name: string, checked: boolean) {
    setSelection((current) => {
      const names = new Set(current?.entries === entries ? current.names : undefined);
      if (checked) names.add(name);
      else names.delete(name);
      return names.size ? { entries, names } : undefined;
    });
  }

  function clearSelection() {
    firstSaveCheckbox.current?.focus();
    setSelection(undefined);
  }

  return (
    <div className="grid min-w-0 gap-2">
      {!loading && !listFailed && selected && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {entries.length > 1 && (
            <Label className="min-h-11">
              <Checkbox
                checked={count === entries.length}
                indeterminate={count < entries.length}
                aria-label="Select all saves"
                disabled={busy}
                className="data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-current data-indeterminate:[&>span]:hidden"
                onCheckedChange={(checked) => {
                  if (checked)
                    setSelection({ entries, names: new Set(entries.map(({ name }) => name)) });
                  else clearSelection();
                }}
              />
              Select all
            </Label>
          )}
          <output className="text-sm text-muted-foreground tabular-nums">{count} selected</output>
          <Button size="sm" variant="ghost" disabled={busy} onClick={clearSelection}>
            Clear selection
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={(event) => onDelete([...selected], event.currentTarget)}
          >
            Delete selected
          </Button>
        </div>
      )}
      <QspScrollArea className="h-72 max-h-[40dvh]" label="Saves">
        <div className="flex flex-col gap-3 pr-3">
          {loading ? (
            <p>Loading saves…</p>
          ) : listFailed ? (
            <div className="flex flex-col gap-3">
              <p>The save list could not be loaded.</p>
              <Button variant="outline" onClick={onRetry}>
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
            <ItemGroup>
              {entries.map((entry, index) => (
                <Item key={entry.name} render={<li />} variant="outline" size="sm">
                  <Label className="min-h-11 min-w-11 justify-center">
                    <Checkbox
                      ref={index === 0 ? firstSaveCheckbox : undefined}
                      aria-label={`Select ${entry.name}`}
                      disabled={busy}
                      checked={selected?.has(entry.name) ?? false}
                      onCheckedChange={(checked) => toggleSave(entry.name, checked)}
                    />
                  </Label>
                  <ItemContent className="min-w-0 basis-40">
                    <ItemTitle className="line-clamp-none max-w-full wrap-anywhere">
                      {entry.name}
                    </ItemTitle>
                    <ItemDescription>{new Date(entry.updatedAt).toLocaleString()}</ItemDescription>
                  </ItemContent>
                  {!selected && (
                    <ItemActions className="flex-wrap">
                      <Button
                        size="sm"
                        variant={saving ? "outline" : "default"}
                        disabled={busy}
                        aria-haspopup={saving ? "dialog" : undefined}
                        onClick={(event) => onSelect(entry.name, event.currentTarget)}
                      >
                        {selectLabel}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void onExport(entry.name)}
                      >
                        Export
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        aria-haspopup="dialog"
                        aria-label={`Delete ${entry.name}`}
                        disabled={busy}
                        onClick={(event) => onDelete([entry.name], event.currentTarget)}
                      >
                        Delete
                      </Button>
                    </ItemActions>
                  )}
                </Item>
              ))}
            </ItemGroup>
          )}
        </div>
      </QspScrollArea>
    </div>
  );
}
