"use client";

import { CloudOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="m-auto flex flex-col items-center gap-3 p-6 text-center">
      <CloudOffIcon aria-hidden className="size-10 text-muted-foreground" strokeWidth={1.5} />
      <h1 className="text-xl font-semibold">Your mail could not be loaded</h1>
      <p className="text-muted-foreground">The mail server may be unreachable, or this folder is gone.</p>
      <Button className="mt-3 h-11 px-5" onClick={() => retry()}>
        Try again
      </Button>
      {/* A full page load, because this screen stays when only the inbox in the address changes. */}
      {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
      <Button variant="ghost" className="h-11 px-5" onClick={() => window.location.assign("/")}>
        Go to start page
      </Button>
    </main>
  );
}
