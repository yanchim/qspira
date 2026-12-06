import type { EngineId, QspListItem } from "./qsp-engine/contracts.ts";

export type QspPrompt =
  | { kind: "message"; text: string; html: boolean }
  | { kind: "input"; text: string; engine: EngineId }
  | { kind: "menu"; items: QspListItem[]; html: boolean };
export type QspDialogRequest = QspPrompt & { id: number };

export type QspModPicker =
  | { browse: () => Promise<string | null> }
  | { directory: string; names: string[] };
