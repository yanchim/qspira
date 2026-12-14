import { createPortal } from "react-dom";

import { Kbd } from "@/components/ui/kbd";
import type { QspPlayer } from "@/hooks/use-qsp-player";
import { useQspShortcuts } from "@/hooks/use-qsp-shortcuts";

type Props = {
  screen: Pick<QspPlayer["screen"], "actions" | "main" | "stats" | "objects">;
  commands: Pick<QspPlayer["commands"], "canChooseAction" | "chooseAction">;
  showChoices: boolean;
};

export function QspShortcuts({ screen, commands, showChoices }: Props) {
  const session = useQspShortcuts(
    showChoices ? screen.actions : undefined,
    commands.canChooseAction,
    commands.chooseAction,
    screen,
  );
  if (!session) return null;

  return createPortal(
    <div
      aria-hidden="true"
      data-qsp-link-hints=""
      className="pointer-events-none fixed inset-0 z-40"
    >
      {session.hints
        .filter((hint) => hint.label.startsWith(session.prefix))
        .map(({ label, style }) => (
          <Kbd
            key={label}
            className="absolute gap-0 px-0 shadow-sm ring-1 ring-foreground/20"
            style={style}
          >
            {session.prefix}
            <span className="text-foreground">{label.slice(session.prefix.length)}</span>
          </Kbd>
        ))}
    </div>,
    document.body,
  );
}
