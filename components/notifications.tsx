"use client";

import { BellIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { subscribe, unsubscribe } from "@/app/actions";
import { Button } from "@/components/ui/button";

type Status = "loading" | "unsupported" | "needs-install" | "blocked" | "off" | "on";

function usesKey(subscription: PushSubscription, publicKey: string) {
  const bytes = new Uint8Array(subscription.options.applicationServerKey ?? new ArrayBuffer(0));
  const key = btoa(String.fromCharCode(...bytes));
  return key.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "") === publicKey;
}

async function readStatus(publicKey: string): Promise<Status> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    // iPadOS identifies itself as a Mac, but only touch devices have several touch points.
    const isIOS =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    return isIOS && !installed ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription || !usesKey(subscription, publicKey)) return "off";
  // Browsers can replace a subscription at any time, so the server is told on every visit.
  await subscribe(subscription.toJSON());
  return "on";
}

// The page and the folder menu both show this section, so a change has to reach every copy.
const CHANGED = "notifications-changed";

function announce(status: Status) {
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: status }));
}

const explanations: Partial<Record<Status, string>> = {
  "needs-install":
    "To get notifications on iPhone, open this page in Safari, tap Share, then Add to Home Screen, and open the app from there.",
  blocked: "Notifications are blocked. Allow them for this app in your phone or browser settings.",
  unsupported: "This browser does not support notifications.",
  off: "Get notified the moment new mail arrives.",
  on: "Notifications are on for this device.",
};

export function Notifications({ publicKey, promptOnly }: { publicKey: string; promptOnly?: boolean }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    readStatus(publicKey).then(setStatus, (reason) => {
      console.error(reason);
      setStatus("off");
    });
    const onChange = (event: Event) => setStatus((event as CustomEvent<Status>).detail);
    window.addEventListener(CHANGED, onChange);
    return () => window.removeEventListener(CHANGED, onChange);
  }, [publicKey]);

  async function toggle() {
    setPending(true);
    setError("");
    try {
      const { pushManager } = await navigator.serviceWorker.ready;
      await (await pushManager.getSubscription())?.unsubscribe();
      if (status === "on") {
        await unsubscribe();
        announce("off");
      } else {
        const subscription = await pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
        await subscribe(subscription.toJSON());
        announce("on");
      }
    } catch (reason) {
      console.error(reason);
      if (Notification.permission === "denied") announce("blocked");
      else setError("That did not work. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (status === "loading" || (promptOnly && (status === "on" || status === "unsupported"))) return null;

  return (
    <section aria-label="Notifications" className="mx-4 mb-3 space-y-3 rounded-xl bg-muted p-4 text-sm">
      <p className="flex gap-3">
        <BellIcon aria-hidden className="size-5 shrink-0 text-primary" />
        {explanations[status]}
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {(status === "on" || status === "off") && (
        <Button variant={status === "on" ? "outline" : "default"} disabled={pending} onClick={toggle} className="h-11 w-full">
          {status === "on" ? "Turn off notifications" : "Turn on notifications"}
        </Button>
      )}
    </section>
  );
}
