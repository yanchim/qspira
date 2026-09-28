import type { ReactNode } from "react";

import { Progress, ProgressLabel } from "@/components/ui/progress";

type StatusMeter =
  | { label: string; value: number; display: string }
  | { label: string; original: HTMLTableCellElement };

function statusMeters(table: HTMLTableElement): StatusMeter[] | null {
  const rows = Array.from(table.rows);
  if (rows.length === 0 || table.querySelector("a, img, video")) return null;

  const meters = rows.map((row): StatusMeter | null => {
    const cells = Array.from(row.cells);
    if (cells.length !== 2) return null;
    const barCell = cells.find((cell) => cell.querySelector("table"));
    const labelCell = cells.find((cell) => cell !== barCell);
    const bar = barCell?.querySelector("table");
    const segments = Array.from(bar?.rows[0]?.cells ?? []);
    const widths = segments.map((cell) =>
      Number(/^([\d.]+)%$/.exec(cell.getAttribute("width") ?? "")?.[1]),
    );
    const label = labelCell?.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (
      !label ||
      !barCell ||
      !bar ||
      bar.rows.length !== 1 ||
      segments.length === 0 ||
      widths.some((width) => !Number.isFinite(width)) ||
      Math.abs(widths.reduce((sum, width) => sum + width, 0) - 100) > 2
    )
      return null;

    const display = bar.textContent.replace(/\s+/g, " ").trim();
    // Extra layers, a second colored segment or a paired value carry independent data.
    if (
      bar.parentElement !== barCell ||
      barCell.childElementCount !== 1 ||
      segments.filter((cell) => cell.hasAttribute("bgcolor")).length > 1 ||
      !/^[+-]?\d+(?:[.,]\d+)?%?$/.test(display)
    )
      return { label, original: barCell };
    const value = segments[0].hasAttribute("bgcolor") ? widths[0] : 0;
    return {
      label,
      value: Math.max(0, Math.min(100, value)),
      display,
    };
  });

  return meters.every((meter) => meter !== null) ? (meters as StatusMeter[]) : null;
}

export function renderQspStatusMeters(
  table: HTMLTableElement,
  key: number,
  renderOriginal: (node: Node, key: number) => ReactNode,
): ReactNode {
  const meters = statusMeters(table);
  if (!meters) return null;
  return (
    <div key={key} className="my-3 flex flex-col gap-3">
      {meters.map((meter, index) =>
        "original" in meter ? (
          <div key={index} className="grid gap-1.5">
            <span className="text-xs">{meter.label}</span>
            <div className="max-w-full min-w-0 overflow-x-auto">
              {Array.from(meter.original.childNodes, renderOriginal)}
            </div>
          </div>
        ) : (
          <Progress key={index} value={meter.value} className="gap-1.5">
            <ProgressLabel className="text-xs">{meter.label}</ProgressLabel>
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {meter.display}
            </span>
          </Progress>
        ),
      )}
    </div>
  );
}
