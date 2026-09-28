import { qspCompatibility } from "../qsp-compatibility/index.ts";
import type { ResourcePaths } from "../qsp-resources.ts";
import type { EngineId, EnginePreference } from "./contracts.ts";

export function selectEngine(
  preference: EnginePreference,
  name: string,
  paths: ResourcePaths,
): EngineId {
  return preference === "auto" ? qspCompatibility(name, paths).preferredEngine : preference;
}
