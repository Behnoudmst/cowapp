"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { MAIL_READ } from "@/components/mark-read";
import { throttle } from "@/lib/throttle";

/** Each reload signs in to the mail server and wakes the phone's radio, so a burst of mail shares one. */
const RELOAD_PAUSE = 2000;

/** Without a connection, a reload would replace the app with the browser's error page. */
const canReload = () =>
  navigator.onLine && document.visibilityState === "visible" && window.location.pathname === "/";

/** Registers the service worker, opens tapped notifications and keeps the open list up to date. */
export function ServiceWorker() {
  const router = useRouter();

  useEffect(() => {
    // Checked again when it runs, because the list can be left or hidden during the pause.
    const reload = throttle(() => canReload() && router.refresh(), RELOAD_PAUSE);
    const refreshList = () => {
      if (canReload()) reload.call();
    };
    const onMessage = ({ data }: MessageEvent) => {
      if (data.type === "open") router.push(data.url);
      if (data.type === "new-mail") refreshList();
    };

    document.addEventListener("visibilitychange", refreshList);
    window.addEventListener("online", refreshList);
    // Going back shows the list as it was left, without asking the server.
    window.addEventListener("popstate", refreshList);
    window.addEventListener(MAIL_READ, refreshList);
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(console.error);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      reload.cancel();
      document.removeEventListener("visibilitychange", refreshList);
      window.removeEventListener("online", refreshList);
      window.removeEventListener("popstate", refreshList);
      window.removeEventListener(MAIL_READ, refreshList);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [router]);

  return null;
}
