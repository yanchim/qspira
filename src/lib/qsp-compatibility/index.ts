import type { EngineId } from "../qsp-engine/contracts.ts";
import { readQspPalette } from "../qsp-palette.ts";
import type { ResourcePaths } from "../qsp-resources.ts";
import { girlLife, matchesGirlLife } from "./girl-life.ts";

export type QuantityAction = { amount: string; code?: string };
export type ShoppingCart = {
  headings: string[];
  rows: {
    values: string[];
    quantity: string;
    remove: QuantityAction[];
    add: QuantityAction[];
    limit: string;
  }[];
};

export type OverviewField = {
  label: string;
  value: string;
  content: HTMLTableCellElement;
  actions: string[];
  expanded?: boolean;
  checked?: boolean;
};

export type Overview = {
  header: Node[];
  rows: { fields: OverviewField[]; fullWidth: boolean }[];
};

export type StatusHeading = {
  title: string;
  expanded: boolean;
};

export type QspCompatibility = {
  readOverview?(table: HTMLTableElement): Overview | undefined;
  portraitHeading?(body: HTMLElement): HTMLTableCellElement | undefined;
  findColorPreviews?(body: HTMLElement): ReadonlySet<Element>;
  readCart?(table: HTMLTableElement): ShoppingCart | undefined;
  preferredEngine: EngineId;
  readPalette: typeof readQspPalette;
  statusHeading?(action: string, text: string): StatusHeading | undefined;
  isEmptyPreview(path: string): boolean;
  isSelectionImage(path: string): boolean;
  isConsoleObject(label: string): boolean;
  modDirectory?(prompt: string): string | undefined;
};
export const genericCompatibility: QspCompatibility = {
  preferredEngine: "modern",
  readPalette: readQspPalette,
  isEmptyPreview: () => false,
  isSelectionImage: () => false,
  isConsoleObject: () => false,
};

export function qspCompatibility(name: string, paths: ResourcePaths): QspCompatibility {
  return matchesGirlLife(name, paths) ? girlLife : genericCompatibility;
}
