import type { DesktopApi } from "../shared/desktop.ts";
import type { QspCompatibility } from "./qsp-compatibility/index.ts";
import type { QspDialogRequest, QspModPicker } from "./qsp-dialog.ts";
import type { QspResources } from "./qsp-resources.ts";

export function qspModPicker(
  dialog: QspDialogRequest | null,
  compatibility: Pick<QspCompatibility, "modDirectory">,
  resources: Pick<QspResources, "desktopRoot" | "key" | "fileNamesIn">,
  browse?: DesktopApi["pickQspLibrary"],
): QspModPicker | undefined {
  if (dialog?.kind !== "input") return;
  const directory = compatibility.modDirectory?.(dialog.text);
  if (!directory) return;

  const root = resources.desktopRoot;
  if (browse && root) {
    const key = resources.key(directory);
    return { browse: () => browse(root, key) };
  }
  return {
    directory,
    names: resources
      .fileNamesIn(directory)
      .filter((name) => /.+\.qsp$/i.test(name))
      .toSorted(),
  };
}
