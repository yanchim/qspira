import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import type { ReactNode } from "react";

import { QspPortraitHeading } from "@/components/qsp-image-preview";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { Overview } from "@/lib/qsp-compatibility";

export function renderQspControlTable(
  overview: Overview,
  key: number,
  execute: (code: string) => void,
  renderChild: (node: Node, key: number) => ReactNode,
  portraitSrc?: string,
) {
  const children: ReactNode[] = [];
  const grid = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3";
  let section:
    | { name: string; label: string; expanded: boolean; code: string; children: ReactNode[] }
    | undefined;
  function finishSection() {
    if (!section) return;
    const { name, label, expanded, code, children: fields } = section;
    children.push(
      <Accordion
        key={name}
        className="col-span-full"
        value={expanded ? [name] : []}
        onValueChange={() => execute(code)}
      >
        <AccordionItem value={name} className="rounded-xl border border-border bg-card">
          <AccordionTrigger className="mx-4 py-4 text-base font-semibold hover:no-underline">
            {label}
          </AccordionTrigger>
          <AccordionContent className={grid + " px-4 pt-3 pb-4"}>{fields}</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    section = undefined;
  }

  for (const [index, { fields, fullWidth }] of overview.rows.entries()) {
    for (const [col, { label, value, content, actions, expanded, checked }] of fields.entries()) {
      if (expanded !== undefined) {
        finishSection();
        section = { name: `section-${index}`, label, expanded, code: actions[0], children: [] };
        continue;
      }
      // The game omits collapsed content itself. Following mod output remains visible.
      if (section && !section.expanded) finishSection();
      const text = (
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-muted-foreground">{label}</span>
          <span className="mt-1 block text-base font-semibold break-words text-foreground">
            {Array.from(content.childNodes, renderChild)}
          </span>
        </span>
      );
      (section?.children ?? children).push(
        <Card
          key={`${index}-${col}`}
          className={fullWidth ? "col-span-full gap-0 py-0" : "gap-0 py-0"}
        >
          {actions.length === 1 && checked === undefined ? (
            <Button
              variant="ghost"
              className="h-full min-h-20 w-full justify-between gap-3 px-4 py-3 text-left"
              aria-label={`Change ${label}, current value ${value}`}
              onClick={() => execute(actions[0])}
            >
              {text}
              <Pencil className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          ) : (
            <CardContent className="flex min-h-20 items-center gap-3 px-4 py-3">
              {actions.length === 2 && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Previous ${label}`}
                  onClick={() => execute(actions[0])}
                >
                  <ChevronLeft />
                </Button>
              )}
              {text}
              {checked !== undefined && (
                <Switch
                  checked={checked}
                  aria-label={`${label}: ${value}`}
                  onCheckedChange={() => execute(actions[0])}
                />
              )}
              {actions.length === 2 && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={`Next ${label}`}
                  onClick={() => execute(actions[1])}
                >
                  <ChevronRight />
                </Button>
              )}
            </CardContent>
          )}
        </Card>,
      );
    }
  }
  finishSection();
  const heading = overview.header.map(renderChild);

  return (
    <div key={key} className={grid + " my-5 text-left"}>
      <div className="col-span-full rounded-lg bg-muted px-4 py-3 text-foreground [&_b]:text-lg [&_small]:block">
        {portraitSrc ? (
          <QspPortraitHeading src={portraitSrc}>{heading}</QspPortraitHeading>
        ) : (
          heading
        )}
      </div>
      {children}
    </div>
  );
}
