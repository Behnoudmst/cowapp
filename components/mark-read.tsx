"use client";

import { useEffect } from "react";
import { markRead } from "@/app/actions";

export const MAIL_READ = "mail-read";

/**
 * Runs only once the message is on screen, so prefetching never marks mail as read. Next keeps left pages and runs
 * this again when they are shown again, which is needed: the message can have been marked as unread since.
 */
export function MarkRead({ account, folder, uid }: { account: string; folder: string; uid: number }) {
  useEffect(() => {
    markRead(account, folder, uid).then(
      // The reader may be back on the list already, which then still shows the message as unread.
      () => window.dispatchEvent(new Event(MAIL_READ)),
      console.error,
    );
  }, [account, folder, uid]);
  return null;
}
