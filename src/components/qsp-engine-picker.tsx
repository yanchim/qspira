import { Cpu } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { EnginePreference } from "@/lib/qsp-engine/contracts";

const labels = {
  auto: "Auto",
  legacy: "5.9.0",
  modern: "5.9.6",
} satisfies Record<EnginePreference, string>;

export function QspEnginePicker({
  value,
  engineVersion,
  onChange,
}: {
  value: EnginePreference;
  engineVersion: string;
  onChange: (value: EnginePreference) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = engineVersion || labels[value];
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`Engine: ${label}`}
            title="Choose engine"
          />
        }
      >
        <Cpu aria-hidden="true" data-icon="inline-start" />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            onChange(next as EnginePreference);
            setOpen(false);
          }}
        >
          <DropdownMenuLabel>Engine for the next game</DropdownMenuLabel>
          {Object.entries(labels).map(([preference, name]) => (
            <DropdownMenuRadioItem key={preference} value={preference}>
              {preference === "auto" ? (
                <span className="flex flex-col gap-0.5">
                  <span>{name}</span>
                  <span className="text-xs text-muted-foreground">
                    Choose by game filename and resources
                  </span>
                </span>
              ) : (
                name
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
