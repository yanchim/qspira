import { useEffect, useState } from "react";

import { desktop } from "@/lib/desktop";

export function useSaveLocation() {
  const [location, setLocation] = useState(() =>
    desktop
      ? { label: "Qspira app data", detail: "Loading folder…" }
      : { label: "This browser", detail: window.location.origin },
  );

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void desktop.getSaveDirectory().then(
      (path) => {
        if (!active) return;
        setLocation(
          path
            ? { label: "Qspira app data", detail: path }
            : { label: "This session only", detail: "Saves are kept until this session ends." },
        );
      },
      () => {
        if (active) setLocation({ label: "Qspira app data", detail: "Folder unavailable." });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return location;
}
