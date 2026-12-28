"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Registers the service worker, opens tapped notifications and keeps the open list up to date. */
export function ServiceWorker() {
  const router = useRouter();

  useEffect(() => {
    const refreshList = () => {
      if (document.visibilityState === "visible" && window.location.pathname === "/") router.refresh();
    };
    const onMessage = ({ data }: MessageEvent) => {
      if (data.type === "open") router.push(data.url);
      if (data.type === "new-mail") refreshList();
    };

    document.addEventListener("visibilitychange", refreshList);
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(console.error);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      document.removeEventListener("visibilitychange", refreshList);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [router]);

  return null;
}
