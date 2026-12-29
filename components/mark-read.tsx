"use client";

import { useEffect, useRef } from "react";
import { markRead } from "@/app/actions";

export const MAIL_READ = "mail-read";

/** Runs only once the message is on screen, so prefetching never marks mail as read. */
export function MarkRead({ account, folder, uid }: { account: string; folder: string; uid: number }) {
  // Next keeps left pages and runs their effects again when they are shown again.
  const marked = useRef("");

  useEffect(() => {
    const message = JSON.stringify([account, folder, uid]);
    if (marked.current === message) return;
    marked.current = message;
    markRead(account, folder, uid).then(
      // The reader may be back on the list already, which then still shows the message as unread.
      () => window.dispatchEvent(new Event(MAIL_READ)),
      (error) => {
        marked.current = "";
        console.error(error);
      },
    );
  }, [account, folder, uid]);
  return null;
}
