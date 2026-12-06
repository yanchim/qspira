import { FolderOpen } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { QspModPicker } from "@/lib/qsp-dialog";

export function QspModBrowse({
  picker,
  onPick,
}: {
  picker: QspModPicker;
  onPick: (name: string) => void;
}) {
  const [browsing, setBrowsing] = useState(false);
  const [error, setError] = useState("");
  const label = (
    <>
      <FolderOpen data-icon="inline-start" /> Browse…
    </>
  );

  async function browse(pick: () => Promise<string | null>) {
    setBrowsing(true);
    setError("");
    try {
      const name = await pick();
      if (name !== null) onPick(name);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBrowsing(false);
    }
  }

  if ("names" in picker) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button type="button" variant="outline" className="self-start" />}
        >
          {label}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-56">
          <DropdownMenuGroup>
            {picker.names.length === 0 && (
              <DropdownMenuLabel>No mods found in {picker.directory}/.</DropdownMenuLabel>
            )}
            {picker.names.map((name) => (
              <DropdownMenuItem key={name} onClick={() => onPick(name.slice(0, -4))}>
                {name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={browsing}
        onClick={() => void browse(picker.browse)}
      >
        {label}
      </Button>
      {error && <output className="text-sm text-destructive">{error}</output>}
    </>
  );
}
