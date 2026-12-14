import { useEffect } from "react";

import { toast } from "@/components/ui/toast";
import { desktop } from "@/lib/desktop";
import { notify } from "@/lib/notifications";

const day = 24 * 60 * 60 * 1000;

export function useUpdateCheck() {
  useEffect(() => {
    const api = desktop;
    if (!api || import.meta.env.DEV) return;
    let disposed = false;
    let lastTag: string | undefined;

    const check = async () => {
      const tag = await api.checkForUpdate().catch(() => null);
      if (disposed || !tag || tag === lastTag) return;
      lastTag = tag;
      toast.add({
        id: "qspira-update",
        type: "info",
        title: `Qspira ${tag} is available`,
        timeout: 0,
        actionProps: {
          children: "View release",
          onClick: () => {
            void api
              .openExternal(`https://github.com/yanchim/qspira/releases/tag/${tag}`)
              .catch((error: unknown) => notify("error", "Could not open release", String(error)));
          },
        },
      });
    };

    void check();
    const timer = window.setInterval(check, day);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, []);
}
