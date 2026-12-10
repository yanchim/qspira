import type { QspEngine, QspErrorData } from "./qsp-engine/contracts.ts";

export function formatQspError(error: QspErrorData): string {
  return `QSP error: ${error.description} (${error.location}:${error.line})`;
}

/** Both engines report invalid world data through events, including during awaited calls. */
export async function openQspWorld(
  api: Pick<QspEngine, "on" | "off"> & {
    openGame(data: ArrayBuffer, isNewGame: boolean): void | Promise<void>;
  },
  data: ArrayBuffer,
) {
  let failure: QspErrorData | undefined;
  const capture = (error: QspErrorData) => {
    failure = error;
  };
  api.on("error", capture);
  try {
    await api.openGame(data, true);
  } finally {
    api.off("error", capture);
  }
  if (failure) throw new Error(formatQspError(failure), { cause: failure });
}
