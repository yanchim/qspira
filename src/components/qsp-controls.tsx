import { cn } from "cn";
import { Boxes, ChevronDown, ListOrdered } from "lucide-react";

import { QspListLabel } from "@/components/qsp-list-label";
import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { useQspShortcuts } from "@/hooks/use-qsp-shortcuts";
import { QspPanel, type QspListItem } from "@/lib/qsp-engine/contracts";
import { plainText } from "@/lib/qsp-text";

type Props = {
  busy: boolean;
  visible: Record<number, boolean>;
  displayObjects: { index: number; item: QspListItem }[];
  htmlEnabled: boolean;
  resolveResource: (path: string) => string | undefined;
  objectsOpen: boolean;
  setObjectsOpen: (open: boolean) => void;
  actions: QspListItem[];
  chooseAction: (index: number) => void;
  canChooseAction: boolean;
  selectObject: (index: number, label: string) => void;
  userInput: string;
  submitInput: () => void;
  updateInput: (text: string) => void;
};
export function QspControls({
  busy,
  visible,
  displayObjects,
  htmlEnabled,
  resolveResource,
  objectsOpen,
  setObjectsOpen,
  actions,
  chooseAction,
  canChooseAction,
  selectObject,
  userInput,
  submitInput,
  updateInput,
}: Props) {
  const showChoices = visible[QspPanel.ACTS] !== false;
  const choose = useQspShortcuts(
    actions,
    showChoices && actions.length > 0 && canChooseAction,
    chooseAction,
  );
  return (
    <aside
      className="flex min-h-0 min-w-0 shrink-0 flex-col border-t border-border/60 lg:h-full lg:w-full lg:border-t-0"
      aria-label="Game controls"
    >
      {visible[QspPanel.OBJS] !== false && displayObjects.length > 0 && (
        <Collapsible
          open={objectsOpen}
          onOpenChange={setObjectsOpen}
          className="flex max-h-[35dvh] min-h-0 shrink-0 flex-col border-b border-border/60 lg:max-h-[40%]"
          aria-label="Objects"
        >
          <header className="flex h-12 shrink-0 items-center gap-2 px-4">
            <Boxes className="size-4" />
            <h2 className="text-sm font-medium">Objects</h2>
            <CollapsibleTrigger
              render={<Button variant="ghost" size="icon-sm" />}
              className="ml-auto"
              aria-label={objectsOpen ? "Collapse objects" : "Expand objects"}
            >
              <ChevronDown
                className={cn(
                  "transition-transform motion-reduce:transition-none",
                  objectsOpen && "rotate-180",
                )}
              />
            </CollapsibleTrigger>
          </header>
          <CollapsibleContent keepMounted className="flex min-h-0 flex-col">
            <QspScrollArea
              className="min-h-0 lg:flex-1"
              label="Object list"
              viewportClassName="h-auto max-h-[calc(35dvh-3rem)] lg:h-full lg:max-h-none"
            >
              <div className="flex flex-col gap-1 px-2 pb-3">
                {displayObjects.map(({ item, index }) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto min-h-8 w-full justify-start px-2 py-1.5 text-left whitespace-normal"
                    key={`${index}-${item.name}`}
                    disabled={busy}
                    onClick={() =>
                      selectObject(index, htmlEnabled ? plainText(item.name) : item.name)
                    }
                  >
                    <QspListLabel
                      item={item}
                      html={htmlEnabled}
                      resolveResource={resolveResource}
                      fallback={`Object ${index + 1}`}
                    />
                  </Button>
                ))}
              </div>
            </QspScrollArea>
          </CollapsibleContent>
        </Collapsible>
      )}
      {showChoices && (
        <section
          className="flex min-h-48 flex-1 flex-col lg:min-h-0"
          aria-label="Available actions"
        >
          <header className="flex h-12 shrink-0 items-center gap-2 px-4">
            <ListOrdered className="size-4" />
            <h2 className="text-sm font-medium">Choices</h2>
          </header>
          <QspScrollArea
            className="min-h-0 lg:flex-1"
            label="Choice list"
            viewportClassName="h-auto lg:h-full"
          >
            <div className="flex flex-col gap-3 px-4 pb-4">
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
                        item={item}
                        html={htmlEnabled}
                        resolveResource={resolveResource}
                        fallback={`Choice ${index + 1}`}
                      />
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No choices available right now.</p>
              )}
            </div>
          </QspScrollArea>
        </section>
      )}
      {visible[QspPanel.INPUT] === true && (
        <form
          className="shrink-0 px-4 pb-4"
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
              onChange={(event) => {
                updateInput(event.target.value);
              }}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton type="submit" disabled={busy}>
                Submit
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      )}
    </aside>
  );
}
