"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Loads the list again by hand, for devices without notifications or when one does not arrive. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  // Without a connection, Next would replace the app with the browser's error page.
  if (!online) return <p role="status" className="px-3 text-sm text-muted-foreground">Offline</p>;

  return (
    <Button
      variant="ghost"
      aria-label="Refresh"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className="size-11"
    >
      <RefreshCwIcon aria-hidden className={cn("size-5", pending && "animate-spin motion-reduce:animate-none")} />
    </Button>
  );
}
