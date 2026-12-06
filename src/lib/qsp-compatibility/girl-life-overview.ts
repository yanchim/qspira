import { readQspExec } from "../qsp-markup.ts";
import type { Overview, OverviewField } from "./index.ts";

// Only ignore whitespace. Images, links and extra text all count as authored content.
function content(node: Node): Node[] {
  return Array.from(node.childNodes).filter(
    (child) => child.nodeType === Node.ELEMENT_NODE || child.textContent?.trim(),
  );
}

function onlyElement(parent: Node): Element | undefined {
  const children = content(parent);
  return children.length === 1 && children[0] instanceof Element ? children[0] : undefined;
}

function overviewAction(node?: Element): string | undefined {
  if (node?.tagName !== "A") return;
  const code = readQspExec(node.getAttribute("href"));
  if (code && /\bgt\s+(['"])intro_overview\1\s*$/i.test(code)) return code;
}

/** Girl Life displays the portrait with VIEW while redrawing this page. */
export function findGirlLifePortraitHeading(body: HTMLElement): HTMLTableCellElement | undefined {
  const headings = body.querySelectorAll<HTMLTableCellElement>(
    'table > tbody > tr:first-child > td[colspan="12"]',
  );
  return Array.from(headings).find(
    (heading) => heading.querySelector("b, strong")?.textContent.trim() === "Character Overview",
  );
}

function readField(cell: HTMLTableCellElement, fullWidth: boolean): OverviewField | undefined {
  const outer = onlyElement(cell);
  const table = outer?.tagName === "A" ? onlyElement(outer) : outer;
  if (
    !(table instanceof HTMLTableElement) ||
    table.rows.length !== 2 ||
    !onlyElement(table)?.matches("tbody") ||
    table.querySelector("caption, th, table")
  )
    return;
  const [head, body] = table.rows;
  const arrows = head.cells.length === 3;
  if ((!arrows && head.cells.length !== 1) || body.cells.length !== 1) return;
  const title = onlyElement(head.cells[arrows ? 1 : 0]);
  const label = title?.textContent.trim();
  const valueCell = body.cells[0];
  const value = valueCell.textContent.trim();
  if (
    !label ||
    !title?.matches("b, strong") ||
    title.children.length ||
    !value ||
    valueCell.querySelector(":not(span, font, b, strong, i, em, small, big, br)")
  )
    return;
  const actions: string[] = [];
  if (arrows) {
    if (outer !== table) return;
    for (const [index, glyph] of [
      [0, "◀"],
      [2, "▶"],
    ] as const) {
      const link = onlyElement(head.cells[index]);
      const code = overviewAction(link);
      if (!code || link?.textContent.trim() !== glyph || link.querySelector(":not(big)")) return;
      actions.push(code);
    }
  } else if (outer !== table) {
    const code = overviewAction(outer);
    if (!code) return;
    actions.push(code);
  }
  const field: OverviewField = { label, value, content: valueCell, actions };
  // A nickname can also be "Yes". Match the game's actual binary assignment first.
  const toggle =
    actions.length === 1 &&
    /^\s*(\w+(?:\[['"]\w+['"]\])?)\s*=\s*1\s*-\s*\1\s*&\s*gt\b/i.exec(actions[0]);
  if (toggle) {
    if (fullWidth && /^overview_show_/i.test(toggle[1]) && /^(visible|hidden)$/i.test(value))
      field.expanded = /^visible$/i.test(value);
    else if (/^(yes|no)$/i.test(value)) field.checked = /^yes$/i.test(value);
  }
  return field;
}

/** Recognize the complete layout emitted by intro_overview's render_cell. */
export function readGirlLifeOverview(table: HTMLTableElement): Overview | undefined {
  const columns = table.querySelectorAll(":scope > colgroup > col").length;
  const [first, ...rest] = table.querySelectorAll<HTMLTableRowElement>(":scope > tbody > tr");
  const header = first && onlyElement(first);
  if (
    columns !== 12 ||
    !(header instanceof HTMLTableCellElement) ||
    header.colSpan !== columns ||
    table.querySelector(":scope > caption, :scope > tfoot, :scope > thead")
  )
    return;
  if (!header.querySelector("b, strong") || header.querySelector("a, img, video")) return;
  let heading = Array.from<Node>(header.childNodes);
  const inner = onlyElement(header);
  if (
    inner instanceof HTMLTableElement &&
    onlyElement(inner)?.matches("tbody") &&
    inner.rows.length === 2 &&
    Array.from(inner.rows).every((row) => row.cells.length === 1)
  ) {
    heading = Array.from(inner.rows).flatMap((row) => Array.from(row.cells[0].childNodes));
  }
  const rows: Overview["rows"] = [];
  let interactive = false;
  for (const row of rest) {
    const fields: OverviewField[] = [];
    const cells = Array.from(row.querySelectorAll<HTMLTableCellElement>(":scope > td"));
    if (cells.length !== row.children.length) return;
    if (cells.every((cell) => !content(cell).length) && row.style.visibility === "hidden") continue;
    const fullWidth = cells.length === 1 && cells[0].colSpan === columns;
    for (const cell of cells) {
      if (cell.rowSpan !== 1 || (!fullWidth && cell.colSpan !== 4)) return;
      const field = readField(cell, fullWidth);
      if (!field) return;
      if (field.actions.length) interactive = true;
      fields.push(field);
    }
    rows.push({ fields, fullWidth });
  }
  if (interactive) return { header: heading, rows };
}
