import type { QspPalette } from "@/lib/qsp-palette";

import { qspStyle } from "./qsp-style.ts";

export const tags = new Set([
  "a",
  "b",
  "big",
  "blockquote",
  "br",
  "caption",
  "center",
  "code",
  "col",
  "colgroup",
  "div",
  "em",
  "font",
  "img",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "del",
  "left",
  "right",
  "centre",
  "hr",
  "i",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tfoot",
  "tr",
  "u",
  "ul",
  "video",
]);
export const discardedTags = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "form",
  "input",
  "button",
]);
const tagClasses: Record<string, string> = {
  b: "font-semibold",
  big: "text-[1.1em] font-medium",
  strong: "font-semibold",
  blockquote: "my-4 border-l-2 border-primary/50 pl-4 italic text-muted-foreground",
  caption: "mb-2 text-sm text-muted-foreground",
  center: "my-4 block text-center",
  code: "rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]",
  em: "italic",
  h1: "mt-7 mb-3 text-2xl font-semibold tracking-tight",
  h2: "mt-6 mb-3 text-xl font-semibold tracking-tight",
  h3: "mt-5 mb-2 text-lg font-semibold",
  h4: "mt-4 mb-2 font-semibold",
  h5: "mt-3 mb-2 font-semibold",
  h6: "mt-3 mb-2 text-sm font-semibold",
  del: "line-through",
  left: "block text-left",
  right: "block text-right",
  centre: "my-4 block text-center",
  hr: "my-6 border-border",
  i: "italic",
  li: "my-1 pl-1",
  ol: "my-4 list-decimal pl-6",
  p: "my-3",
  pre: "my-4 overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-sm whitespace-pre-wrap",
  small: "text-xs text-muted-foreground",
  table: "w-full max-w-full border-collapse text-left text-sm",
  td: "border-b border-border px-3 py-2 align-top",
  th: "border-b border-border bg-muted/50 px-3 py-2 align-top font-medium",
  tr: "even:bg-muted/20",
  ul: "my-4 list-disc pl-6",
};

export function qspPresentation(node: Element, palette?: QspPalette) {
  const tag = node.tagName.toLowerCase();
  const attributes: Record<string, unknown> = {};
  let className = tagClasses[tag];
  if (tag === "td" || tag === "th") {
    for (const name of ["colSpan", "rowSpan"] as const) {
      const value = Number(node.getAttribute(name.toLowerCase()));
      if (Number.isInteger(value) && value > 0 && value <= 100) attributes[name] = value;
    }
    // Keep a standalone price together, even when the game makes it a link.
    if (/^\s*\d[\d.,\s]*\p{Sc}\s*$/u.test(node.textContent))
      className += " whitespace-nowrap [&_button]:whitespace-nowrap [&_a]:whitespace-nowrap";
  }
  if (tag === "th" && node.hasAttribute("scope")) attributes.scope = node.getAttribute("scope");
  return {
    ...attributes,
    className,
    style: qspStyle(node, palette),
    title: node.getAttribute("title") || undefined,
  };
}
