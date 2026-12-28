"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { sendMessage } from "@/app/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { buildReply } from "@/lib/reply";
import { cn } from "@/lib/utils";

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function ComposeForm({ reply }: { reply?: ReturnType<typeof buildReply> }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const size = formData
      .getAll("attachments")
      .reduce((total, file) => total + (file instanceof File ? file.size : 0), 0);
    setError("");
    setWarning("");
    if (size > MAX_ATTACHMENT_BYTES) return setError("Attachments can be 25 MB in total.");

    setPending(true);
    try {
      const result = await sendMessage(formData);
      if (result.error) return setError(result.error);
      // Next keeps recently visited pages alive, so the sent text has to be cleared.
      form.reset();
      if (result.warning) setWarning(result.warning);
      else router.push("/");
    } catch {
      setError("The connection was lost. Check your Sent folder before trying again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-2 py-2">
        <Link href="/" aria-label="Close" className={cn(buttonVariants({ variant: "ghost" }), "size-11")}>
          <XIcon className="size-5" />
        </Link>
        <h1 className="flex-1 text-lg font-semibold">{reply ? "Reply" : "New message"}</h1>
        <Button type="submit" disabled={pending} className="h-11 px-4">
          {pending ? "Sending…" : "Send"}
        </Button>
      </header>
      <main className="flex flex-1 flex-col gap-4 p-4">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {warning && (
          <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
            {warning}
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="text" inputMode="email" autoCapitalize="none" autoComplete="email" required defaultValue={reply?.to} className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cc">Cc</Label>
          <Input id="cc" name="cc" type="text" inputMode="email" autoCapitalize="none" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="subject">Subject</Label>
          <Input id="subject" name="subject" defaultValue={reply?.subject} className="h-11" />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="body">Message</Label>
          <Textarea id="body" name="body" defaultValue={reply?.text} className="min-h-60 flex-1" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="attachments">Attachments</Label>
          <Input id="attachments" name="attachments" type="file" multiple className="h-11" />
        </div>
        <input type="hidden" name="inReplyTo" defaultValue={reply?.inReplyTo} />
        <input type="hidden" name="references" defaultValue={reply?.references} />
      </main>
    </form>
  );
}
