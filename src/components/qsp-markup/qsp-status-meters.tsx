import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";

import { Progress, ProgressLabel } from "@/components/ui/progress";
import { readStatusMeters } from "@/lib/qsp-status-meters";

import { qspStyle } from "./qsp-style";

export function renderQspStatusMeters(
  table: HTMLTableElement,
  key: number,
  renderOriginal: (node: Node, key: number) => ReactNode,
): ReactNode {
  const meters = readStatusMeters(table);
  if (!meters) return null;
  return (
    <div key={key} className="@container my-3 flex flex-col gap-2.5">
      {meters.map((meter, index) => {
        // The source table pads labels with nonbreaking spaces. The layout provides its own gap.
        const label = Array.from(meter.label.childNodes, (node, i) => {
          const child = renderOriginal(node, i);
          if (typeof child !== "string") return child;
          const text = node.previousSibling ? child : child.trimStart();
          return node.nextSibling ? text : text.trimEnd();
        });
        const side = cn("min-w-0 wrap-anywhere", !meter.labelFirst && "@xs:order-last");
        const { fontSize, color } = qspStyle(meter.label);
        if ("original" in meter)
          return (
            <div key={index} className="grid gap-1 @xs:flex @xs:items-center @xs:gap-2">
              <span className={side} style={{ fontSize, color }}>
                {label}
              </span>
              <div data-qsp-scroll-x="" className="min-w-0 overflow-x-auto">
                {Array.from(meter.original.childNodes, renderOriginal)}
              </div>
            </div>
          );
        const fill = qspStyle(meter.fill);
        const style = {
          "--primary": fill.backgroundColor,
          "--bar-width": qspStyle(meter.bar).width ?? "100%",
          fontSize: fontSize ?? fill.fontSize,
        } as CSSProperties;
        return (
          <Progress
            key={index}
            value={meter.value}
            aria-valuetext={meter.display}
            style={style}
            className="items-baseline gap-x-2 gap-y-1 leading-snug @xs:flex-nowrap @xs:items-center @xs:[&_[data-slot=progress-track]]:w-(--bar-width)"
          >
            <ProgressLabel
              style={{ color }}
              className={cn(side, "flex-1 text-[length:inherit] leading-snug @xs:flex-[1_0_7rem]")}
            >
              {label}
            </ProgressLabel>
            <span className="shrink-0 text-right whitespace-nowrap text-muted-foreground tabular-nums @xs:order-1 @xs:min-w-[3ch]">
              {meter.display}
            </span>
          </Progress>
        );
      })}
    </div>
  );
}
