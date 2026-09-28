import legacyWasmUrl from "@qsp/engine-legacy/qsp-engine.wasm?url";
import modernWasmUrl from "@qsp/engine-modern/qsp-engine.wasm?url";

import { adaptQspEngine, type QspInstance, type RawQspEngine } from "./adapter";
import type { EngineId } from "./contracts";

async function readWasm(url: string) {
  let failure: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { cache: attempt === 0 ? "default" : "reload" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (error) {
      failure = error;
    }
  }
  throw new Error(`Could not load the QSP WASM engine: ${String(failure)}`, { cause: failure });
}

/** Each package and WASM asset is loaded only when its engine is selected. */
export async function loadQspEngine(
  id: EngineId,
  busyChanged: (busy: boolean) => void,
  onTrap: (error: WebAssembly.RuntimeError) => void,
) {
  const bytes = readWasm(id === "legacy" ? legacyWasmUrl : modernWasmUrl);
  async function create(): Promise<QspInstance> {
    if (id === "legacy") {
      const [{ initQspEngine }, wasm] = await Promise.all([import("@qsp/engine-legacy"), bytes]);
      const api = await initQspEngine(wasm);
      return { raw: api, cleanup: () => api._cleanup() };
    }
    const [{ initQspEngine }, wasm] = await Promise.all([import("@qsp/engine-modern"), bytes]);
    const api = await initQspEngine(wasm);
    return { raw: api as unknown as RawQspEngine, cleanup: () => api.dispose() };
  }
  const { raw, cleanup } = await create();
  return adaptQspEngine(raw, id, cleanup, busyChanged, onTrap, create);
}
