import { readQspExec } from "./qsp-markup.ts";

/** Recognizes header-only navigation without consuming data-table headers. */
export function readQspNavigation(table: HTMLTableElement) {
  if (table.querySelector("td, table, img, video")) return null;
  const cells = Array.from(table.rows).flatMap((row) => Array.from(row.cells));
  if (cells.length < 2 || cells.some((cell) => cell.colSpan !== 1 || cell.rowSpan !== 1))
    return null;

  const parsed = cells.map((cell) => {
    const label = cell.textContent?.trim() ?? "";
    const links = cell.querySelectorAll("a");
    const title = cell.getAttribute("title")?.trim();
    const code = links.length === 1 ? readQspExec(links[0].getAttribute("href")) : undefined;
    // Some menus leave an unused array slot, producing an empty exec link.
    const placeholder =
      !label && (links.length === 0 || (links.length === 1 && code?.trim() === ""));
    // A non-action label with a help hint and explicit color represents a disabled tab.
    const disabled = links.length === 0 && Boolean(title && cell.querySelector("font[color]"));
    const valid =
      label &&
      (links.length === 0 ||
        (links.length === 1 && code !== undefined && links[0].textContent?.trim() === label));
    return { label, code, valid, placeholder, disabled, title };
  });
  const items = parsed.filter((item) => !item.placeholder);
  if (
    items.length < 2 ||
    items.some((item) => !item.valid) ||
    !items.some((item) => item.code !== undefined) ||
    items.filter((item) => item.code === undefined && !item.disabled).length > 1
  )
    return null;

  return items;
}
