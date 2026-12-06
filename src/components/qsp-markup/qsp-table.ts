import type { ReactNode } from "react";

import type { QspInlineImage } from "@/hooks/use-qsp-scene-view";
import type { QspCompatibility } from "@/lib/qsp-compatibility";

import { renderQspControlTable } from "./qsp-control";
import { renderQspItemTable } from "./qsp-item-table";
import { renderQspNavigation } from "./qsp-navigation";
import { renderQspStatusIcons } from "./qsp-status-icons";
import { renderQspStatusMeters } from "./qsp-status-meters";

type RenderChild = (node: Node, key: number) => ReactNode;

export function renderStoryTable(
  table: HTMLTableElement,
  key: number,
  execute: (code: string) => void,
  compatibility: QspCompatibility,
  renderChild: RenderChild,
  portrait?: QspInlineImage,
) {
  const navigation = renderQspNavigation(table, key, execute);
  if (navigation) return navigation;
  const items = renderQspItemTable(table, key, execute, renderChild, compatibility);
  if (items) return items;
  const overview = compatibility.readOverview?.(table);
  if (overview)
    return renderQspControlTable(
      overview,
      key,
      execute,
      renderChild,
      table === portrait?.heading.closest("table") ? portrait.src : undefined,
    );
}

export function renderStatusTable(
  table: HTMLTableElement,
  key: number,
  execute: (code: string) => void,
  resolveResource: (path: string) => string | undefined,
  renderOriginal: RenderChild,
) {
  return (
    renderQspStatusIcons(table, key, execute, resolveResource) ??
    renderQspStatusMeters(table, key, renderOriginal)
  );
}
