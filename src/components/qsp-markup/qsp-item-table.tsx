import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { genericCompatibility, type QspCompatibility } from "@/lib/qsp-compatibility";
import { readQspExec } from "@/lib/qsp-markup";

function isEmptyPreview(cell: Element, compatibility: QspCompatibility): boolean {
  const images = Array.from(cell.querySelectorAll("img"));
  return (
    !cell.textContent?.trim() &&
    !cell.querySelector("a, video") &&
    images.length > 0 &&
    images.every((image) => compatibility.isEmptyPreview(image.getAttribute("src") ?? ""))
  );
}

function actionLabel(anchor: Element): string {
  const image = anchor.querySelector("img");
  const label =
    anchor.textContent?.trim() ||
    anchor.getAttribute("title") ||
    image?.getAttribute("alt") ||
    image?.getAttribute("title");
  if (label) return label;
  const name = (image?.getAttribute("src") ?? "")
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, "")
    .replace(/_(?:on|off)$/, "")
    .replace(/[_-]/g, " ");
  return name ? name[0].toUpperCase() + name.slice(1) : "Select";
}

/** Image inventories with labelled columns and trailing per-row actions. */
export function renderQspItemTable(
  table: HTMLTableElement,
  key: number,
  execute: (code: string) => void,
  renderChild: (node: Node, key: number) => ReactNode,
  compatibility: QspCompatibility = genericCompatibility,
): ReactNode {
  const [header, ...body] = Array.from(table.rows);
  const headers = Array.from(header?.cells ?? []);
  const labels = headers.map((cell) => cell.textContent?.trim() ?? "");
  const actionStart = labels.findIndex((label) => !label);
  if (
    actionStart < 3 ||
    headers.some((cell) => cell.tagName !== "TH" || cell.querySelector("a, img, video, table")) ||
    labels.slice(actionStart).some(Boolean)
  )
    return null;
  const rows = body.filter((row) => row.cells.length > 0);
  if (
    !rows.length ||
    !rows.every(
      (row) =>
        row.cells.length === headers.length &&
        Array.from(row.cells).every((cell) => cell.colSpan === 1 && cell.rowSpan === 1) &&
        Array.from(row.cells)
          .slice(1, actionStart)
          .some((cell) => cell.querySelector("img")) &&
        Array.from(row.cells)
          .slice(actionStart)
          .some((cell) => cell.querySelector("a[href]")),
    )
  )
    return null;

  return (
    <div
      key={key}
      className="my-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-4 text-left"
    >
      {rows.map((row, rowIndex) => {
        const cells = Array.from(row.cells);
        const title = cells[0].textContent?.trim() || `Slot ${rowIndex + 1}`;
        const previews = cells.slice(1, actionStart);
        const empty = previews.every((cell) => isEmptyPreview(cell, compatibility));
        return (
          <Card key={rowIndex} size="sm" aria-label={title}>
            <CardHeader>
              <CardTitle>
                {cells[0].textContent.trim() || cells[0].querySelector("a, img, video")
                  ? Array.from(cells[0].childNodes, renderChild)
                  : title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {empty ? (
                <p className="text-muted-foreground">No items saved in this slot.</p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3">
                  {previews.map((cell, index) => (
                    <div key={index} className="flex min-w-0 flex-col gap-2">
                      <p className="text-xs text-muted-foreground">{labels[index + 1]}</p>
                      {isEmptyPreview(cell, compatibility) ? (
                        <p className="text-sm text-muted-foreground">Empty</p>
                      ) : (
                        <div className="[&_img]:m-0 [&_img]:max-h-36 [&_img]:object-contain">
                          {Array.from(cell.childNodes, renderChild)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              {cells.slice(actionStart).flatMap((cell, cellIndex) =>
                Array.from(cell.childNodes, (node, nodeIndex) => {
                  const childKey = `${cellIndex}-${nodeIndex}`;
                  if (node instanceof HTMLAnchorElement) {
                    const code = readQspExec(node.getAttribute("href"));
                    if (code !== undefined)
                      return (
                        <Button
                          key={childKey}
                          size="sm"
                          variant="outline"
                          onClick={() => execute(code)}
                        >
                          {actionLabel(node)}
                        </Button>
                      );
                  }
                  return <span key={childKey}>{renderChild(node, nodeIndex)}</span>;
                }),
              )}
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
