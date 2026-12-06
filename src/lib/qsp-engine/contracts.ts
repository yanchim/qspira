export const QspPanel = { ACTS: 0, OBJS: 1, STAT: 2, INPUT: 3, MAIN: 4, VIEW: 5 } as const;
export type EngineId = "legacy" | "modern";
// The legacy callback writes UTF-32. The modern callback uses UTF-16 code units.
export const inputLimits: Record<EngineId, number> = { legacy: 126, modern: 511 };
export function inputLength(id: EngineId, value: string): number {
  return id === "legacy" ? Array.from(value).length : value.length;
}
export type EnginePreference = "auto" | EngineId;
export type QspListItem = { name: string; image: string; title?: string };
export type QspErrorData = {
  errorCode: number;
  description: string;
  location: string;
  actionIndex: number;
  line: number;
  localLine: number;
  lineSrc: string;
};
export type QspScalar<Name extends string> = Name extends `$${string}` ? string : number;
export type QspViewOrigin = "script" | "save";

export type QspEvents = {
  main_changed: (text: string, isNewDesc?: boolean) => void;
  stats_changed: (text: string) => void;
  actions_changed: (items: QspListItem[]) => void;
  objects_changed: (items: QspListItem[]) => void;
  panel_visibility: (panel: number, shown: boolean) => void;
  user_input: (text: string) => void;
  error: (error: QspErrorData) => void;
  menu: (items: QspListItem[], respond: (index: number) => void) => void;
  msg: (text: string, close: () => void) => void;
  input: (text: string, respond: (text: string) => void) => void;
  version: (type: string, respond: (text: string) => void) => void;
  wait: (ms: number, complete: () => void) => void;
  timer: (ms: number) => void;
  view: (path: string, origin: QspViewOrigin) => void;
  open_game: (path: string, isNewGame: boolean, complete: () => void) => void;
  save_game: (path: string, complete: () => void) => void;
  load_save: (path: string, complete: () => void) => void;
  is_play: (path: string, respond: (playing: boolean) => void) => void;
  play_file: (path: string, volume: number, ready: () => void) => void;
  close_file: (path: string, ready: () => void) => void;
};

/** The player owns this contract; package-specific APIs stop at the adapter. */
export interface QspEngine {
  readonly id: EngineId;
  readonly busy: boolean;
  on<E extends keyof QspEvents>(event: E, listener: QspEvents[E]): void;
  off<E extends keyof QspEvents>(event: E, listener: QspEvents[E]): void;
  version(): string;
  readVariable<Name extends string>(name: Name): QspScalar<Name>;
  readVariableByKey<Name extends string>(name: Name, key: string): QspScalar<Name>;
  openGame(data: ArrayBuffer, isNewGame: boolean): Promise<void>;
  restartGame(): Promise<void>;
  saveGame(): Promise<ArrayBuffer | null>;
  loadSave(data: ArrayBuffer): Promise<void>;
  selectAction(index: number): Promise<void>;
  execSelectedAction(): Promise<void>;
  selectObject(index: number): Promise<void>;
  execCode(code: string): Promise<void>;
  execCounter(): Promise<void>;
  setInputText(text: string): Promise<void>;
  submitInput(text: string): Promise<void>;
  whenIdle(): Promise<void>;
  dispose(): void;
}
