"use client";

import { useEffect } from "react";
import { markRead } from "@/app/actions";

/** Runs only once the message is on screen, so prefetching never marks mail as read. */
export function MarkRead({ folder, uid }: { folder: string; uid: number }) {
  useEffect(() => {
    markRead(folder, uid).catch(console.error);
  }, [folder, uid]);
  return null;
}
