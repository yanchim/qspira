import { useRef } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { SaveConfirmation } from "./use-save-manager";

export function QspSaveConfirmation({
  confirmation,
  busy,
  error,
  fileStorage,
  onClose,
  onConfirm,
  finalFocus,
}: {
  confirmation: SaveConfirmation;
  busy: boolean;
  error: string;
  fileStorage: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  finalFocus: (deleted: boolean) => HTMLElement | null;
}) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const accepted = useRef(false);
  const deleting = confirmation.kind === "delete";
  const action = deleting ? "Delete save" : "Overwrite save";
  const location = fileStorage ? "the selected save folder" : "the default save location";
  const description = deleting
    ? `This will permanently delete ${confirmation.name} from ${location}.`
    : `This will replace the contents of ${confirmation.name}.`;

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          accepted.current = false;
          onClose();
        }
      }}
    >
      <AlertDialogContent
        initialFocus={cancelButton}
        finalFocus={() => finalFocus(deleting && accepted.current)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{action}?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelButton} disabled={busy}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={() => {
              accepted.current = true;
              void onConfirm();
            }}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
