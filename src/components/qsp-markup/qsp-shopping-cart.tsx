import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { ShoppingCart } from "@/lib/qsp-compatibility";

function CartTable({ cart, execute }: { cart: ShoppingCart; execute: (code: string) => void }) {
  const { headings, rows } = cart;
  return (
    <div className="@container">
      <table className="block w-full overflow-hidden rounded-lg border text-left text-sm whitespace-normal @2xl:table @2xl:table-fixed">
        <colgroup className="hidden @2xl:table-column-group">
          <col />
          <col className="w-[12%]" />
          <col className="w-[14%]" />
          <col className="w-[13%]" />
          <col className="w-60" />
        </colgroup>
        <thead className="hidden bg-muted @2xl:table-header-group">
          <tr>
            {[...headings.slice(0, 4), headings[5]].map((label, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block divide-y @2xl:table-row-group">
          {rows.map(({ values, quantity, remove, add, limit }, i) => {
            const item = values[0];
            function buttons(actions: typeof add, operation: "Add" | "Remove") {
              return actions.map(({ amount, code }) => (
                <Button
                  key={amount}
                  size="sm"
                  variant="outline"
                  type="button"
                  className="w-full px-0 tabular-nums"
                  disabled={!code}
                  aria-label={`${operation} ${amount} · ${item}`}
                  onClick={code ? () => execute(code) : undefined}
                >
                  {operation === "Add" ? "+" : "−"}
                  {amount}
                </Button>
              ));
            }
            return (
              <tr
                key={i}
                className="grid grid-cols-3 gap-x-3 gap-y-2 p-3 even:bg-muted/30 @2xl:table-row"
              >
                <th
                  scope="row"
                  className="col-span-full text-base font-medium @2xl:px-3 @2xl:py-2 @2xl:text-sm"
                >
                  {item}
                </th>
                {values.slice(1).map((value, j) => (
                  <td key={j} className="whitespace-nowrap tabular-nums @2xl:px-3">
                    <span className="block text-xs text-muted-foreground @2xl:hidden">
                      {headings[j + 1]}
                    </span>
                    {value}
                  </td>
                ))}
                <td className="col-span-full @2xl:px-3 @2xl:py-2">
                  <span className="block text-xs text-muted-foreground @2xl:hidden">
                    {headings[5]}
                  </span>
                  <div className="grid w-full max-w-54 grid-cols-[1fr_1fr_2.5rem_1fr_1fr] items-center gap-1">
                    {buttons(remove, "Remove")}
                    <span className="relative text-center font-medium tabular-nums">
                      {quantity}
                      {limit && (
                        <small className="absolute inset-x-0 top-full text-[10px] leading-none text-muted-foreground">
                          {limit}
                        </small>
                      )}
                    </span>
                    {buttons(add, "Add")}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function layoutCaption(node: Element | null) {
  if (node?.tagName !== "CENTER" || node.childElementCount !== 1) return;
  const table = node.firstElementChild;
  if (
    !(table instanceof HTMLTableElement) ||
    table.rows.length !== 1 ||
    table.rows[0].cells.length !== 1
  )
    return;
  if (!table.querySelector("b, strong") || table.querySelector("a, img, video, table")) return;
  return table.textContent.trim();
}

export function renderShoppingPage(
  body: HTMLElement,
  readCart: (table: HTMLTableElement) => ShoppingCart | undefined,
  execute: (code: string) => void,
  render: (node: Node, key: number) => ReactNode,
): ReactNode[] | undefined {
  const nodes = Array.from(body.childNodes);
  for (const [index, node] of nodes.entries()) {
    if (!(node instanceof HTMLElement) || node.tagName !== "CENTER") continue;
    const table = node.firstElementChild;
    if (!(table instanceof HTMLTableElement) || node.childElementCount !== 1) continue;
    const cart = readCart(table);
    if (!cart) continue;
    const title = layoutCaption(node.previousElementSibling);
    const total = layoutCaption(node.nextElementSibling);
    const first = title ? nodes.indexOf(node.previousElementSibling!) : index;
    const last = total ? nodes.indexOf(node.nextElementSibling!) : index;
    const section = (
      <section
        key={index}
        className="my-3 grid gap-3 rounded-xl border bg-card p-3 text-left text-card-foreground"
        aria-label={title || "Shopping cart"}
      >
        {title && <h2 className="text-xl font-semibold">{title}</h2>}
        <CartTable cart={cart} execute={execute} />
        {total && <p className="text-sm font-semibold">{total}</p>}
      </section>
    );
    return nodes.map((child, i) => {
      if (i === index) return section;
      if (i >= first && i <= last && (child instanceof Element || !child.textContent?.trim()))
        return null;
      return render(child, i);
    });
  }
}
