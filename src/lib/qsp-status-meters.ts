type StatusMeter = {
  label: HTMLTableCellElement;
  labelFirst: boolean;
} & (
  | { bar: HTMLTableElement; value: number; display: string; fill: HTMLTableCellElement }
  | { original: HTMLTableCellElement }
);

export function readStatusMeters(table: HTMLTableElement): StatusMeter[] | null {
  const rows = Array.from(table.rows).filter((row) => row.closest("table") === table);
  if (rows.length === 0 || table.querySelector("a, img, video")) return null;

  const meters = rows.map((row): StatusMeter | null => {
    const cells = Array.from(row.cells).filter((cell) => cell.parentElement === row);
    if (cells.length !== 2) return null;
    const barCell = cells.find((cell) => cell.querySelector("table"));
    const labelCell = cells.find((cell) => cell !== barCell);
    const bar = barCell?.querySelector("table");
    const segments = Array.from(bar?.rows[0]?.cells ?? []);
    const widths = segments.map((cell) =>
      Number(/^([\d.]+)%$/.exec(cell.getAttribute("width") ?? "")?.[1]),
    );

    if (
      !labelCell?.textContent.trim() ||
      labelCell.querySelector("table") ||
      !barCell ||
      !bar ||
      bar.rows.length !== 1 ||
      segments.length === 0 ||
      widths.some((width) => !Number.isFinite(width)) ||
      Math.abs(widths.reduce((sum, width) => sum + width, 0) - 100) > 2
    )
      return null;

    const label = { label: labelCell, labelFirst: cells[0] === labelCell };
    const display = bar.textContent.replace(/\s+/g, " ").trim();
    // Extra layers, a second colored segment or a paired value carry independent data.
    if (
      bar.parentElement !== barCell ||
      barCell.childElementCount !== 1 ||
      segments.length > 2 ||
      segments
        .slice(1)
        .some((cell) => cell.hasAttribute("bgcolor") || cell.style.backgroundColor) ||
      barCell.textContent.trim() !== bar.textContent.trim() ||
      !/^[+-]?\d+(?:[.,]\d+)?%?$/.test(display)
    )
      return { ...label, original: barCell };
    const value =
      segments[0].hasAttribute("bgcolor") || segments[0].style.backgroundColor ? widths[0] : 0;
    return {
      ...label,
      bar,
      fill: segments[0],
      value: Math.max(0, Math.min(100, value)),
      display,
    };
  });

  return meters.every((meter) => meter !== null) ? meters : null;
}
