"use client";

import { SendIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { sendMessage } from "@/app/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { buildReply } from "@/lib/reply";
import { formatSize } from "@/lib/params";
import { cn } from "@/lib/utils";

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

const row = "flex items-center gap-2 border-b px-4 focus-within:border-primary focus-within:shadow-[inset_0_-1px_0_var(--primary)]";
const label = "w-16 shrink-0 font-normal text-muted-foreground";
const field = "rounded-none border-0 px-0 focus-visible:ring-0 md:text-base dark:bg-transparent";

type Props = {
  accounts: string[];
  from: string;
  /** Where Close and a finished Send lead. */
  back: string;
  title?: string;
  reply?: ReturnType<typeof buildReply>;
  /** The original message and those of its attachments that can be sent along. */
  forward?: {
    account: string;
    folder: string;
    uid: number;
    attachments: { index: number; name: string; size: number }[];
  };
};

export function ComposeForm({ accounts, from, back, title = "New message", reply, forward }: Props) {
  const router = useRouter();
  const [sender, setSender] = useState(from);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const forwarded = formData.getAll("forwardIndex").map(Number);
    const size = [
      ...formData.getAll("attachments").filter((file) => file instanceof File),
      ...(forward?.attachments ?? []).filter(({ index }) => forwarded.includes(index)),
    ].reduce((total, file) => total + file.size, 0);
    setError("");
    setWarning("");
    if (size > MAX_ATTACHMENT_BYTES) return setError("Attachments can be 25 MB in total.");

    setPending(true);
    try {
      const result = await sendMessage(formData);
      if (result.error) return setError(result.error);
      // Next keeps recently visited pages alive, so the sent text has to be cleared.
      form.reset();
      setSender(from);
      if (result.warning) setWarning(result.warning);
      else {
        toast.add({ title: "Message sent" });
        router.push(back);
      }
    } catch {
      setError("The connection was lost. Check your Sent folder before trying again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-background px-2 py-2">
        <Link href={back} aria-label="Close" className={cn(buttonVariants({ variant: "ghost" }), "size-11")}>
          <XIcon className="size-5" />
        </Link>
        <h1 className="flex-1 text-xl font-semibold">{title}</h1>
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-5">
          {pending ? <Spinner aria-hidden /> : <SendIcon aria-hidden />}
          {pending ? "Sending…" : "Send"}
        </Button>
      </header>
      <main className="flex flex-1 flex-col">
        {error && (
          <p role="alert" className="mx-4 mb-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {warning && (
          <p role="alert" className="mx-4 mb-2 rounded-xl bg-muted p-3 text-sm">
            {warning}
          </p>
        )}
        {accounts.length > 1 ? (
          <div className={row}>
            <Label htmlFor="from" className={label}>From</Label>
            <Select
              name="from"
              // The chosen inbox can be removed while this page is kept alive.
              value={accounts.includes(sender) ? sender : from}
              onValueChange={(email) => setSender(email ?? from)}
            >
              <SelectTrigger id="from" className={cn(field, "min-w-0 flex-1 text-base data-[size=default]:h-12")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((email) => (
                  <SelectItem key={email} value={email} className="min-h-11 text-base">
                    {email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <input type="hidden" name="from" defaultValue={from} />
        )}
        <div className={row}>
          <Label htmlFor="to" className={label}>To</Label>
          <Input id="to" name="to" type="text" inputMode="email" autoCapitalize="none" autoComplete="email" required defaultValue={reply?.to} className={cn(field, "h-12")} />
        </div>
        <div className={row}>
          <Label htmlFor="cc" className={label}>Cc</Label>
          <Input id="cc" name="cc" type="text" inputMode="email" autoCapitalize="none" defaultValue={reply?.cc} className={cn(field, "h-12")} />
        </div>
        <div className={row}>
          <Label htmlFor="subject" className={label}>Subject</Label>
          <Input id="subject" name="subject" defaultValue={reply?.subject} className={cn(field, "h-12")} />
        </div>
        <div className={row}>
          <Label htmlFor="attachments" className={label}>Attach</Label>
          <Input id="attachments" name="attachments" type="file" multiple className={cn(field, "h-12 py-2 text-sm text-muted-foreground file:mr-3 file:h-8 file:rounded-full file:bg-secondary file:px-3 file:text-secondary-foreground md:text-sm")} />
        </div>
        {forward && forward.attachments.length > 0 && (
          <fieldset className="border-b px-4 py-2">
            <legend className="sr-only">Attachments of the original message</legend>
            <input type="hidden" name="forwardAccount" defaultValue={forward.account} />
            <input type="hidden" name="forwardFolder" defaultValue={forward.folder} />
            <input type="hidden" name="forwardUid" defaultValue={forward.uid} />
            {forward.attachments.map(({ index, name, size }) => (
              <Label key={index} className="min-h-11 gap-3 font-normal">
                <input type="checkbox" name="forwardIndex" value={index} defaultChecked className="size-5 accent-primary" />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="text-muted-foreground">{formatSize(size)}</span>
              </Label>
            ))}
          </fieldset>
        )}
        <Label htmlFor="body" className="sr-only">Message</Label>
        <Textarea id="body" name="body" placeholder="Write your message" defaultValue={reply?.text} className={cn(field, "min-h-60 flex-1 p-4")} />
        <input type="hidden" name="inReplyTo" defaultValue={reply?.inReplyTo} />
        <input type="hidden" name="references" defaultValue={reply?.references} />
      </main>
    </form>
  );
}
