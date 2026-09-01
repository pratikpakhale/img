"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { pluralize } from "@/lib/format";
import { useWorkspace } from "./store";

/**
 * The store records what happened; this turns it into something the user sees.
 * Keeping toasts out of the store is what lets every action stay a plain state
 * transition.
 */
export function useNotices() {
  const notice = useWorkspace((state) => state.notice);
  const clearNotice = useWorkspace((state) => state.clearNotice);

  useEffect(() => {
    if (!notice) return;

    if (notice.kind === "removed") {
      toast(`${notice.count} ${pluralize(notice.count, "image")} removed`, {
        action: { label: "Undo", onClick: notice.restore },
      });
    } else if (notice.kind === "saved") {
      toast.success(notice.message, { description: notice.detail });
    } else if (notice.kind === "failed") {
      toast.error(notice.message, { description: notice.detail });
    } else {
      toast("Export stopped");
    }

    clearNotice();
  }, [notice, clearNotice]);
}
