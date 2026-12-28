"use client";

import { useEffect } from "react";
import { markRead } from "@/app/actions";

/** Runs only once the message is on screen, so prefetching never marks mail as read. */
export function MarkRead({ account, folder, uid }: { account: string; folder: string; uid: number }) {
  useEffect(() => {
    markRead(account, folder, uid).catch(console.error);
  }, [account, folder, uid]);
  return null;
}
