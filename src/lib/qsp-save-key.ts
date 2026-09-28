import type { EngineId } from "./qsp-engine/contracts.ts";

// QSP 5.9.0 saves predate multiple engines and keep their bare SHA-256 key.
const modernSuffix = ":modern";

export async function gameSaveKey(data: ArrayBuffer, engine: EngineId): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return engine === "legacy" ? hash : hash + modernSuffix;
}

export function sameSaveEngine(first: string, second: string): boolean {
  return first.endsWith(modernSuffix) === second.endsWith(modernSuffix);
}
