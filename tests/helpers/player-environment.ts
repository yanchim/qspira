import { after } from "node:test";
import { fileURLToPath } from "node:url";

import { Window } from "happy-dom";
import { createServer } from "vite";

export const window = new Window();
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { configurable: true, value: true });
for (const key of [
  "window",
  "localStorage",
  "document",
  "DOMParser",
  "Node",
  "Element",
  "HTMLElement",
  "HTMLAnchorElement",
  "HTMLTableElement",
  "HTMLTableRowElement",
  "HTMLTableCellElement",
] as const)
  Object.defineProperty(globalThis, key, { configurable: true, value: window[key] });

// Use the same TSX modules and aliases as the player, without starting a web server.
export const vite = await createServer({
  configFile: false,
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
after(async () => {
  await vite.close();
  await window.happyDOM.close();
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});
