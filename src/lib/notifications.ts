import { toast } from "@/components/ui/toast";

const timeout = { success: 3500, error: 7000, warning: 0 };

export function notify(type: keyof typeof timeout, title: string, description?: string) {
  toast.add({ type, title, description, timeout: timeout[type] });
}
