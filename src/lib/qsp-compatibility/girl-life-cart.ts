import { readQspExec } from "../qsp-markup.ts";
import type { QuantityAction, ShoppingCart } from "./index.ts";

function actions(cells: HTMLTableCellElement[], operation: "add" | "remove", amounts: string[]) {
  const result: QuantityAction[] = amounts.map((amount) => ({ amount }));
  for (const [index, cell] of cells.entries()) {
    const link = cell.querySelector("a");
    if (!link) {
      if (cell.childElementCount || cell.textContent.trim()) return;
      continue;
    }
    if (
      cell.childElementCount !== 1 ||
      cell.firstElementChild !== link ||
      cell.textContent.trim() !== link.textContent.trim() ||
      link.querySelector("a, table, video")
    )
      return;
    const label = link.textContent.trim();
    if (label && label.replace(/^[+−-]/, "") !== amounts[index]) return;
    const code = readQspExec(link.getAttribute("href"));
    const match =
      /^\s*(?:gt|goto)\s+(['"])item_cart\1\s*,\s*(['"])(add|remove)\2\s*,\s*\d+\s*,\s*(\d+)\s*$/i.exec(
        code ?? "",
      );
    if (!code || !match || match[3].toLowerCase() !== operation || match[4] !== amounts[index])
      return;
    result[index].code = code;
  }
  return result;
}

export function readGirlLifeCart(table: HTMLTableElement): ShoppingCart | undefined {
  const [head, ...body] = Array.from(table.rows);
  if (
    !head ||
    !body.length ||
    table.caption ||
    table.tFoot ||
    head.querySelector("a, img, video, table")
  )
    return;
  const columns = Array.from(head.cells);
  if (
    columns.length !== 7 ||
    columns.some(
      (cell, i) => cell.tagName !== "TH" || cell.colSpan !== (i === 4 || i === 6 ? 2 : 1),
    )
  )
    return;
  const headings = columns.map((cell) => cell.textContent.trim());
  const decreases = headings[4].match(/\d+/g);
  const increases = headings[6].match(/\d+/g);
  if (decreases?.length !== 2 || increases?.length !== 2) return;
  const rows: ShoppingCart["rows"] = [];
  for (const row of body) {
    const cells = Array.from(row.cells);
    if (cells.length !== 9 && !(cells.length === 8 && cells[7].colSpan === 2)) return;
    const textCells = [...cells.slice(0, 4), cells[6]];
    if (cells.length === 8) textCells.push(cells[7]);
    if (textCells.some((cell) => cell.querySelector("a, img, video, table"))) return;
    const remove = actions(cells.slice(4, 6), "remove", decreases);
    const add = actions(cells.length === 8 ? [] : cells.slice(7), "add", increases);
    if (!remove || !add) return;
    rows.push({
      values: cells.slice(0, 4).map((cell) => cell.textContent.trim()),
      quantity: cells[6].textContent.trim(),
      remove,
      add,
      limit: cells.length === 8 ? cells[7].textContent.trim() : "",
    });
  }
  if (
    !rows.some((row) => [...row.remove, ...row.add].some((action) => action.code)) &&
    (headings[4] !== "Remove 10/1" || headings[6] !== "Add 1/10")
  )
    return;
  return { headings, rows };
}
