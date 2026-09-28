import { Button } from "@/components/ui/button";
import { readQspNavigation } from "@/lib/qsp-navigation";

import { hasTableBackground } from "./qsp-style";

/** QSP navigation uses header-only tables, optionally with a plain-text current page. */
export function renderQspNavigation(
  table: HTMLTableElement,
  key: number,
  execute: (code: string) => void,
) {
  const items = readQspNavigation(table);
  if (!items || hasTableBackground(table)) return null;

  return (
    <nav key={key} aria-label="Game navigation" className="my-3 flex flex-wrap gap-2 text-left">
      {items.map(({ label, code, disabled, title }, index) => (
        <Button
          key={index}
          type="button"
          variant={code === undefined && !disabled ? "default" : "outline"}
          size="sm"
          aria-current={code === undefined && !disabled ? "page" : undefined}
          disabled={disabled}
          title={title}
          className="h-auto min-h-8 max-w-full whitespace-normal"
          onClick={code === undefined ? undefined : () => execute(code)}
        >
          {label}
        </Button>
      ))}
    </nav>
  );
}
