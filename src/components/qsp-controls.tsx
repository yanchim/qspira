import { QspListLabel } from "@/components/qsp-list-label";
import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { useQspShortcuts } from "@/hooks/use-qsp-shortcuts";
import type { QspListItem } from "@/lib/qsp-engine/contracts";
import type { QspPalette } from "@/lib/qsp-palette";
import { plainText } from "@/lib/qsp-text";

type ListProps = {
  palette?: QspPalette;
  busy: boolean;
  htmlEnabled: boolean;
  resolveResource: (path: string) => string | undefined;
};

export function QspObjects({
  busy,
  palette,
  displayObjects,
  htmlEnabled,
  resolveResource,
  selectObject,
}: ListProps & {
  displayObjects: { index: number; item: QspListItem }[];
  selectObject: (index: number, label: string) => void;
}) {
  return (
    <QspScrollArea
      className="min-h-0 lg:flex-1"
      label="Object list"
      viewportClassName="h-auto max-h-[35dvh] lg:h-full lg:max-h-none"
    >
      <div className="flex flex-col gap-1 px-2 pt-2 pb-3">
        {displayObjects.map(({ item, index }) => (
          <Button
            variant="ghost"
            size="sm"
            className="h-auto min-h-8 w-full justify-start px-2 py-1.5 text-left whitespace-normal"
            key={`${index}-${item.name}`}
            disabled={busy}
            onClick={() => selectObject(index, htmlEnabled ? plainText(item.name) : item.name)}
          >
            <QspListLabel
              palette={palette}
              item={item}
              html={htmlEnabled}
              resolveResource={resolveResource}
              fallback={`Object ${index + 1}`}
            />
          </Button>
        ))}
      </div>
    </QspScrollArea>
  );
}

export function QspChoices({
  busy,
  palette,
  showChoices,
  showInput,
  htmlEnabled,
  resolveResource,
  actions,
  chooseAction,
  canChooseAction,
  userInput,
  submitInput,
  updateInput,
}: ListProps & {
  showChoices: boolean;
  showInput: boolean;
  actions: QspListItem[];
  chooseAction: (index: number) => void;
  canChooseAction: boolean;
  userInput: string;
  submitInput: () => void;
  updateInput: (text: string) => void;
}) {
  const choose = useQspShortcuts(
    actions,
    showChoices && actions.length > 0 && canChooseAction,
    chooseAction,
  );
  return (
    <>
      {showChoices && (
        <QspScrollArea
          className="min-h-0 lg:flex-1"
          label="Action list"
          viewportClassName="h-auto lg:h-full"
        >
          <div className="flex flex-col gap-3 px-4 pt-2 pb-4">
            {actions.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {actions.map((item, index) => (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 w-full justify-start gap-2 text-left whitespace-normal"
                    key={`${index}-${item.name}`}
                    aria-keyshortcuts={
                      index < 9 ? String(index + 1) : index === 9 ? "0" : undefined
                    }
                    disabled={!canChooseAction}
                    onClick={() => choose(index)}
                  >
                    <Kbd className="shrink-0 tabular-nums">{index + 1}</Kbd>
                    <QspListLabel
                      palette={palette}
                      item={item}
                      html={htmlEnabled}
                      resolveResource={resolveResource}
                      fallback={`Action ${index + 1}`}
                    />
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No actions available right now.</p>
            )}
          </div>
        </QspScrollArea>
      )}
      {showInput && (
        <form
          className="shrink-0 px-4 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitInput();
          }}
        >
          <InputGroup>
            <InputGroupInput
              disabled={busy}
              aria-label="Game input"
              placeholder="Enter a command…"
              value={userInput}
              onChange={(event) => updateInput(event.target.value)}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton type="submit" disabled={busy}>
                Submit
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      )}
    </>
  );
}
