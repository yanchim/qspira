import { createElement, Fragment } from "react";

import { toast } from "@/components/ui/toast";

import { desktop } from "./desktop";

const timeout = { success: 3500, error: 7000, warning: 0 };

function errorDescription(detail: string, feedback = "") {
  return createElement(
    Fragment,
    null,
    createElement(
      "span",
      { className: "block select-text wrap-anywhere whitespace-pre-wrap" },
      detail,
    ),
    createElement("span", { role: "status", className: "block empty:sr-only" }, feedback),
  );
}

export function notify(type: keyof typeof timeout, title: string, description?: string) {
  if (type !== "error" || !description) {
    toast.add({ type, title, description, timeout: timeout[type] });
    return;
  }

  const message = `${title}\n${description}`;
  const id = toast.add({
    id: `error:${message}`,
    type,
    title,
    description: errorDescription(description),
    timeout: 0,
    actionProps: {
      children: "Copy",
      "aria-label": "Copy error details",
      onClick: async () => {
        let feedback = "Copied.";
        try {
          if (desktop) await desktop.copyText(message);
          else await navigator.clipboard.writeText(message);
        } catch (error) {
          console.warn("Could not copy error details", error);
          feedback = desktop
            ? "Copy failed. Restart Qspira or select the message to copy it."
            : "Copy failed. Select the message to copy it.";
        }
        toast.update(id, { description: errorDescription(description, feedback) });
      },
    },
  });
}
