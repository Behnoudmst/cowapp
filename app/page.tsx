import { InboxIcon, PenLineIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FloatingLink } from "@/components/floating-link";
import { FolderMenu } from "@/components/folder-menu";
import { LoadingList } from "@/components/loading";
import { LocalTime } from "@/components/local-time";
import { Notifications } from "@/components/notifications";
import { SearchForm } from "@/components/search-form";
import { SenderAvatar } from "@/components/sender-avatar";
import { buttonVariants } from "@/components/ui/button";
import { getMailbox } from "@/lib/imap";
import { mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { vapidKeys } from "@/lib/push";
import { withAccount } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function MailboxPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingList />}>
      <Mailbox searchParams={searchParams} />
    </Suspense>
  );
}

async function Mailbox({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const folder = textParam(params.folder) || "INBOX";
  const search = textParam(params.q).trim();
  const page = numberParam(params.page);
  const { email, folders, messages, hasOlder } = await withAccount(async (account) => ({
    email: account.email,
    ...(await getMailbox(account, folder, page, search)),
  }));
  const { publicKey } = vapidKeys();
  const EmptyIcon = search ? SearchXIcon : InboxIcon;
  const link = cn(buttonVariants({ variant: "outline" }), "h-11 px-4");

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-background px-2 py-2">
        <FolderMenu email={email} folders={folders} current={folder} publicKey={publicKey} />
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">
          {folders.find(({ path }) => path === folder)?.name ?? folder}
        </h1>
      </header>
      <main className="flex-1 pb-28">
        <div className="px-4 pb-3">
          <SearchForm key={`${folder}:${search}`} folder={folder} search={search} />
        </div>
        <Notifications publicKey={publicKey} promptOnly />
        {search && (
          <div className="flex items-center justify-between gap-2 pr-2 pl-4 text-sm text-muted-foreground">
            <p className="min-w-0 truncate">Results for “{search}”</p>
            <Link href={mailUrl("/", { folder })} className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-3 text-primary")}>
              Clear
            </Link>
          </div>
        )}
        {messages.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-6 py-20 text-center text-muted-foreground">
            <EmptyIcon aria-hidden className="size-10" strokeWidth={1.5} />
            <p>{search ? "Nothing found. Try another word." : "No messages here."}</p>
          </div>
        )}
        <ul className="px-2">
          {messages.map(({ uid, person, subject, date, seen }) => (
            <li key={uid}>
              <Link
                href={mailUrl("/message", { folder, uid })}
                className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted"
              >
                <SenderAvatar name={person} highlight={!seen} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    {!seen && <span className="sr-only">Unread</span>}
                    <span className={cn("min-w-0 flex-1 truncate", !seen && "font-semibold")}>{person}</span>
                    <LocalTime
                      date={date}
                      className={cn("shrink-0 text-xs", seen ? "text-muted-foreground" : "font-semibold text-primary")}
                    />
                  </span>
                  <span className={cn("block truncate text-sm", seen ? "text-muted-foreground" : "font-medium")}>
                    {subject}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {(page > 0 || hasOlder) && (
          <nav aria-label="Pages" className="flex justify-between p-4">
            {page > 0 && (
              <Link href={mailUrl("/", { folder, q: search, page: page - 1 })} className={link}>
                Newer
              </Link>
            )}
            {hasOlder && (
              <Link
                href={mailUrl("/", { folder, q: search, page: page + 1 })}
                className={`${link} ml-auto`}
              >
                Older
              </Link>
            )}
          </nav>
        )}
      </main>
      <FloatingLink href="/compose" label="Compose" icon={PenLineIcon} />
    </>
  );
}
