import type { QspEngine, QspErrorData } from "./qsp-engine/contracts.ts";

type EngineEvents = Pick<QspEngine, "on" | "off">;

export function formatQspError(error: QspErrorData): string {
  return `QSP error: ${error.description} (${error.location}:${error.line})`;
}

/** Both engines report errors through events, including during awaited calls. */
async function captureError(api: EngineEvents, run: () => void | Promise<void>) {
  let failure: QspErrorData | undefined;
  const capture = (error: QspErrorData) => {
    failure = error;
  };
  api.on("error", capture);
  try {
    await run();
    return failure;
  } finally {
    api.off("error", capture);
  }
}

export async function openQspWorld(
  api: EngineEvents & { openGame(data: ArrayBuffer, isNewGame: boolean): void | Promise<void> },
  data: ArrayBuffer,
) {
  const failure = await captureError(api, () => api.openGame(data, true));
  if (failure) throw new Error(formatQspError(failure), { cause: failure });
}

export function restartQspGame(api: Pick<QspEngine, "on" | "off" | "restartGame">) {
  return captureError(api, () => api.restartGame());
}
