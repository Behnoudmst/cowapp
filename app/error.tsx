"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="m-auto space-y-4 p-6 text-center">
      <h1 className="text-lg font-semibold">Your mail could not be loaded</h1>
      <p className="text-sm text-muted-foreground">The mail server may be unreachable, or this folder is gone.</p>
      <Button className="h-11 px-4" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
