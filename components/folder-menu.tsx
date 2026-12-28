"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { signOut } from "@/app/actions";
import { Notifications } from "@/components/notifications";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Folder } from "@/lib/imap";
import { mailUrl } from "@/lib/params";
import { cn } from "@/lib/utils";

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
        className="gap-0 overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle className="truncate pr-8">{email}</SheetTitle>
        </SheetHeader>
        <nav aria-label="Folders" className="flex flex-1 flex-col px-2">
          {folders.map(({ path, name }) => (
            <Link
              key={path}
              href={mailUrl("/", { folder: path })}
              onClick={() => setOpen(false)}
              aria-current={path === current ? "page" : undefined}
              className={cn(buttonVariants({ variant: path === current ? "secondary" : "ghost" }), "h-11 justify-start px-3")}
            >
              <span className="truncate">{name}</span>
            </Link>
          ))}
        </nav>
        <Notifications publicKey={publicKey} />
        <form action={signOut} className="p-4">
          <Button type="submit" variant="outline" className="h-11 w-full">
            Sign out
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
