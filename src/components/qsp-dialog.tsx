import { useId, useState, type ComponentProps } from "react";

import { QspListLabel } from "@/components/qsp-list-label";
import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspModBrowse } from "@/components/qsp-mod-browse";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { QspDialogRequest, QspModPicker } from "@/lib/qsp-dialog";
import { inputLimits, inputLength } from "@/lib/qsp-engine/contracts";

export function QspDialog({
  request,
  onResolve,
  markup,
  modPicker,
}: {
  request: QspDialogRequest;
  markup: Pick<
    ComponentProps<typeof QspMarkup>,
    "resolveResource" | "resourcePaths" | "execute" | "palette" | "compatibility"
  >;
  onResolve: (value?: string | number) => void;
  modPicker?: QspModPicker;
}) {
  const [value, setValue] = useState("");
  const errorId = useId();
  const tooLong =
    request.kind === "input" && inputLength(request.engine, value) > inputLimits[request.engine];

  return (
    <Dialog open onOpenChange={(open) => !open && onResolve()}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto"
        showCloseButton={request.kind !== "message"}
      >
        <DialogHeader>
          <DialogTitle>
            {request.kind === "message"
              ? "Game message"
              : request.kind === "input"
                ? modPicker
                  ? "Install mod"
                  : "Game input"
                : "Choose an option"}
          </DialogTitle>
          {request.kind === "message" && (
            <DialogDescription render={<div />} className="whitespace-pre-line">
              <QspMarkup {...markup} enabled={request.html} html={request.text} />
            </DialogDescription>
          )}
          {request.kind === "input" && (
            <DialogDescription className="whitespace-pre-wrap">{request.text}</DialogDescription>
          )}
        </DialogHeader>
        {request.kind === "input" && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!tooLong) onResolve(value);
            }}
          >
            <Field data-invalid={tooLong || undefined}>
              <Input
                aria-label={modPicker ? "Mod name" : "Response"}
                aria-invalid={tooLong || undefined}
                aria-describedby={tooLong ? errorId : undefined}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              {tooLong && (
                <FieldError id={errorId}>
                  Shorten your response to {inputLimits[request.engine]} characters before
                  continuing.
                  {request.engine === "modern" &&
                    value.length !== Array.from(value).length &&
                    " This engine counts some characters, including emoji, as two."}
                </FieldError>
              )}
            </Field>
            {modPicker && (
              <QspModBrowse
                picker={modPicker}
                onPick={(name) => {
                  if (inputLength(request.engine, name) > inputLimits[request.engine])
                    setValue(name);
                  else onResolve(name);
                }}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onResolve()}>
                Cancel
              </Button>
              <Button type="submit" disabled={tooLong}>
                {modPicker ? "Install" : "Continue"}
              </Button>
            </DialogFooter>
          </form>
        )}
        {request.kind === "menu" && (
          <>
            <div className="flex max-h-[min(60dvh,24rem)] flex-col gap-2 overflow-y-auto">
              {request.items.map((item, index) => (
                <Button
                  key={index}
                  variant="outline"
                  className="h-auto min-h-10 justify-start text-left whitespace-normal"
                  onClick={() => onResolve(index)}
                >
                  <QspListLabel
                    palette={markup.palette}
                    item={item}
                    html={request.html}
                    resolveResource={markup.resolveResource}
                    fallback={`Option ${index + 1}`}
                  />
                </Button>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onResolve()}>
                Cancel
              </Button>
            </DialogFooter>
          </>
        )}
        {request.kind === "message" && (
          <DialogFooter>
            <Button onClick={() => onResolve()}>Continue</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
