import { PanelsTopLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  workspacePanels,
  workspaceWindowIds,
  type WorkspaceWindowId,
} from "@/lib/qsp-workspace-preferences";

export function QspWindowMenu({
  hiddenWindows,
  setWindowVisible,
}: {
  hiddenWindows: WorkspaceWindowId[];
  setWindowVisible: (id: WorkspaceWindowId, visible: boolean) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
        <PanelsTopLeft aria-hidden="true" data-icon="inline-start" /> View
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Game windows</DropdownMenuLabel>
          {workspaceWindowIds.map((id) => (
            <DropdownMenuCheckboxItem
              key={id}
              checked={!hiddenWindows.includes(id)}
              onCheckedChange={(visible) => setWindowVisible(id, visible)}
            >
              {workspacePanels[id]}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
