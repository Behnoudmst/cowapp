"use client";

import {
  ArchiveIcon,
  FileTextIcon,
  FolderIcon,
  InboxIcon,
  LogOutIcon,
  MailMinusIcon,
  type LucideIcon,
  MenuIcon,
  SendIcon,
  ShieldAlertIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { removeInbox, signOut } from "@/app/actions";
import { type Inbox, InboxList } from "@/components/inbox-list";
import { Notifications } from "@/components/notifications";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Folder } from "@/lib/imap";
import { mailUrl } from "@/lib/params";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  "\\Inbox": InboxIcon,
  "\\Drafts": FileTextIcon,
  "\\Sent": SendIcon,
  "\\Archive": ArchiveIcon,
  "\\Junk": ShieldAlertIcon,
  "\\Trash": Trash2Icon,
};

type Props = {
  inboxes: Inbox[];
  /** Empty while all inboxes are shown. */
  account: string;
  folders: Folder[];
  current: string;
  publicKey: string;
};

export function FolderMenu({ inboxes, account, folders, current, publicKey }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" aria-label="Menu" className="size-11" />}>
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="gap-0 overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="flex-row items-center gap-2 py-2 pr-2">
          <SheetTitle className="min-w-0 flex-1 truncate">Inboxes</SheetTitle>
          <SheetClose render={<Button variant="ghost" aria-label="Close" className="size-11" />}>
            <XIcon className="size-5" />
          </SheetClose>
        </SheetHeader>
        <InboxList inboxes={inboxes} current={account} onNavigate={() => setOpen(false)} />
        {folders.length > 0 && <h2 className="px-4 pt-4 pb-2 text-base font-medium">Folders</h2>}
        <nav aria-label="Folders" className="flex flex-1 flex-col px-2 pb-4">
          {folders.map(({ path, name, specialUse }) => {
            const Icon = icons[specialUse ?? ""] ?? FolderIcon;
            return (
              <Link
                key={path}
                href={mailUrl("/", { account, folder: path })}
                onClick={() => setOpen(false)}
                aria-current={path === current ? "page" : undefined}
                className={cn(
                  buttonVariants({ variant: path === current ? "secondary" : "ghost" }),
                  "h-12 justify-start gap-3 px-3 text-base",
                )}
              >
                <Icon aria-hidden className="size-5" />
                <span className="truncate">{name}</span>
              </Link>
            );
          })}
        </nav>
        <Notifications publicKey={publicKey} />
        <div className="px-2">
          <ThemeSwitch />
          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            className={cn(buttonVariants({ variant: "ghost" }), "h-12 w-full justify-start gap-3 px-3 text-base")}
          >
            <UserIcon aria-hidden className="size-5" />
            Your name
          </Link>
        </div>
        {account && inboxes.length > 1 && (
          <form action={removeInbox.bind(null, account)} onSubmit={() => setOpen(false)} className="px-2">
            <Button type="submit" variant="ghost" className="h-12 w-full justify-start gap-3 px-3 text-base">
              <MailMinusIcon aria-hidden className="size-5" />
              Remove inbox
            </Button>
          </form>
        )}
        <form action={signOut} className="px-2 pb-2">
          <Button type="submit" variant="ghost" className="h-12 w-full justify-start gap-3 px-3 text-base">
            <LogOutIcon aria-hidden className="size-5" />
            {inboxes.length > 1 ? "Sign out of all inboxes" : "Sign out"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
