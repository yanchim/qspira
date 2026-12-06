import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import type { QspSaveInfo } from "@/lib/qsp-saves";

import type { SaveManagerProps } from "./use-save-manager";

type SaveListProps = {
  entries: QspSaveInfo[];
  loading: boolean;
  listFailed: boolean;
  busy: boolean;
  mode: SaveManagerProps["mode"];
  fromOtherBuild: boolean;
  onSelect: (name: string, trigger: HTMLButtonElement) => void;
  onExport: (name: string) => Promise<void>;
  onDelete: (entry: QspSaveInfo, trigger: HTMLButtonElement) => void;
  onRetry: () => void;
};

export function QspSaveList({
  entries,
  loading,
  listFailed,
  busy,
  mode,
  fromOtherBuild,
  onSelect,
  onExport,
  onDelete,
  onRetry,
}: SaveListProps) {
  const saving = mode === "save";
  const selectLabel = saving ? "Overwrite" : fromOtherBuild ? "Load in current build" : "Load";

  return (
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
            {entries.map((entry) => (
              <Item key={entry.name} render={<li />} variant="outline" size="sm">
                <ItemContent className="min-w-0 basis-40">
                  <ItemTitle className="line-clamp-none max-w-full wrap-anywhere">
                    {entry.name}
                  </ItemTitle>
                  <ItemDescription>{new Date(entry.updatedAt).toLocaleString()}</ItemDescription>
                </ItemContent>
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
                    onClick={(event) => onDelete(entry, event.currentTarget)}
                  >
                    Delete
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </div>
    </QspScrollArea>
  );
}
