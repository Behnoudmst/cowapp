"use client";

import {
  ArchiveIcon,
  FileTextIcon,
  FolderIcon,
  InboxIcon,
  LogOutIcon,
  type LucideIcon,
  MenuIcon,
  SendIcon,
  ShieldAlertIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { signOut } from "@/app/actions";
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

type Props = { email: string; folders: Folder[]; current: string; publicKey: string };

export function FolderMenu({ email, folders, current, publicKey }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" aria-label="Folders" className="size-11" />}>
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="gap-0 overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="flex-row items-center gap-2 py-2 pr-2">
          <SheetTitle className="min-w-0 flex-1 truncate">{email}</SheetTitle>
          <SheetClose render={<Button variant="ghost" aria-label="Close" className="size-11" />}>
            <XIcon className="size-5" />
          </SheetClose>
        </SheetHeader>
        <nav aria-label="Folders" className="flex flex-1 flex-col px-2">
          {folders.map(({ path, name, specialUse }) => {
            const Icon = icons[specialUse ?? ""] ?? FolderIcon;
            return (
              <Link
                key={path}
                href={mailUrl("/", { folder: path })}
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
        </div>
        <form action={signOut} className="px-2 pb-2">
          <Button type="submit" variant="ghost" className="h-12 w-full justify-start gap-3 px-3 text-base">
            <LogOutIcon aria-hidden className="size-5" />
            Sign out
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
