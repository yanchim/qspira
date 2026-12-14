import type { QspPlayer } from "@/hooks/use-qsp-player";
import { useQspShortcuts } from "@/hooks/use-qsp-shortcuts";

type Props = {
  screen: Pick<QspPlayer["screen"], "actions" | "main" | "stats" | "objects">;
  commands: Pick<QspPlayer["commands"], "canChooseAction" | "chooseAction">;
  showChoices: boolean;
};

export function QspShortcuts({ screen, commands, showChoices }: Props) {
  useQspShortcuts(
    showChoices ? screen.actions : undefined,
    commands.canChooseAction,
    commands.chooseAction,
    screen,
  );
  return null;
}
