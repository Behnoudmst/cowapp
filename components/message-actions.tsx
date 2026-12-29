"use client";

import {
  ArchiveIcon,
  EllipsisVerticalIcon,
  FolderIcon,
  ForwardIcon,
  InboxIcon,
  MailIcon,
  ShieldAlertIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { deleteForever, markUnread, moveMessage } from "@/app/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { Folder } from "@/lib/imap";
import { cn } from "@/lib/utils";

type Props = {
  account: string;
  folder: string;
  uid: number;
  folders: Folder[];
  /** The list to return to once the message has left this folder. */
  back: string;
  forwardHref: string;
};

type Trigger = "archive" | "delete" | "more";

const item = "h-12 w-full justify-start gap-3 px-3 text-base";

export function MessageActions({ account, folder, uid, folders, back, forwardHref }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [trigger, setTrigger] = useState<Trigger>("more");
  const [pending, startTransition] = useTransition();

  const special = (use: string) => folders.find(({ specialUse }) => specialUse === use)?.path;
  const [inbox, archive, junk, trash] = ["\\Inbox", "\\Archive", "\\Junk", "\\Trash"].map(special);

  /** The spinner replaces the icon of the button that was pressed, or of More for anything in the sheet. */
  function run(pressed: Trigger, done: string, action: () => Promise<string | null>) {
    setTrigger(pressed);
    setOpen(false);
    setError("");
    startTransition(async () => {
      const problem = await action().catch(() => "The connection was lost. Check the folder before trying again.");
      if (!problem) toast.add({ title: done });
      // Replaced, so that going back does not lead to a message that is no longer here.
      startTransition(() => (problem ? setError(problem) : router.replace(back)));
    });
  }

  const move = (pressed: Trigger, done: string, target: string) =>
    run(pressed, done, () => moveMessage(account, folder, uid, target));
  const icon = (name: Trigger, idle: ReactNode) =>
    pending && trigger === name ? <Spinner className="size-5" /> : idle;

  function remove() {
    if (trash && folder !== trash) return move("delete", "Message deleted", trash);
    if (window.confirm("Delete this message forever?")) {
      run("delete", "Message deleted forever", () => deleteForever(account, folder, uid));
    }
  }

  return (
    <>
      {archive && folder !== archive && (
        <Button
          variant="ghost"
          aria-label="Archive"
          disabled={pending}
          onClick={() => move("archive", "Message archived", archive)}
          className="size-11"
        >
          {icon("archive", <ArchiveIcon className="size-5" />)}
        </Button>
      )}
      {trash && (
        <Button
          variant="ghost"
          aria-label={folder === trash ? "Delete forever" : "Delete"}
          disabled={pending}
          onClick={remove}
          className="size-11"
        >
          {icon("delete", <Trash2Icon className="size-5" />)}
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={<Button variant="ghost" aria-label="More" disabled={pending} className="size-11" />}>
          {icon("more", <EllipsisVerticalIcon className="size-5" />)}
        </SheetTrigger>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-h-[80dvh] max-w-2xl gap-0 overflow-y-auto rounded-t-2xl px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="px-3 pb-2">
            <SheetTitle>Message</SheetTitle>
          </SheetHeader>
          <Link
            href={forwardHref}
            onClick={() => setOpen(false)}
            className={cn(buttonVariants({ variant: "ghost" }), item)}
          >
            <ForwardIcon aria-hidden className="size-5" />
            Forward
          </Link>
          <Button
            variant="ghost"
            className={item}
            onClick={() => run("more", "Marked as unread", () => markUnread(account, folder, uid))}
          >
            <MailIcon aria-hidden className="size-5" />
            Mark as unread
          </Button>
          {junk && folder !== junk && (
            <Button variant="ghost" className={item} onClick={() => move("more", "Marked as spam", junk)}>
              <ShieldAlertIcon aria-hidden className="size-5" />
              Mark as spam
            </Button>
          )}
          {junk && folder === junk && inbox && (
            <Button variant="ghost" className={item} onClick={() => move("more", "Moved to inbox", inbox)}>
              <InboxIcon aria-hidden className="size-5" />
              Not spam
            </Button>
          )}
          <h2 className="px-3 pt-4 pb-2 text-base font-medium">Move to</h2>
          {folders
            .filter(({ path }) => path !== folder)
            .map(({ path, name }) => (
              <Button key={path} variant="ghost" className={item} onClick={() => move("more", `Moved to ${name}`, path)}>
                <FolderIcon aria-hidden className="size-5" />
                <span className="truncate">{name}</span>
              </Button>
            ))}
        </SheetContent>
      </Sheet>
      {error && (
        <p role="alert" className="order-last basis-full rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
