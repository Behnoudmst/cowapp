import { PenLineIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FolderMenu } from "@/components/folder-menu";
import { LocalTime } from "@/components/local-time";
import { Notifications } from "@/components/notifications";
import { SearchForm } from "@/components/search-form";
import { buttonVariants } from "@/components/ui/button";
import { getMailbox } from "@/lib/imap";
import { mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { vapidKeys } from "@/lib/push";
import { withAccount } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function MailboxPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading mail…</p>}>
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
  const link = cn(buttonVariants({ variant: "outline" }), "h-11 px-4");

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-2 py-2">
        <FolderMenu email={email} folders={folders} current={folder} publicKey={publicKey} />
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">
          {folders.find(({ path }) => path === folder)?.name ?? folder}
        </h1>
        <SearchForm key={`${folder}:${search}`} folder={folder} search={search} />
      </header>
      <Notifications publicKey={publicKey} promptOnly />
      <main className="flex-1 pb-24">
        {messages.length === 0 && (
          <p className="p-6 text-center text-muted-foreground">
            {search ? `Nothing found for “${search}”.` : "No messages here."}
          </p>
        )}
        <ul className="divide-y">
          {messages.map(({ uid, person, subject, date, seen }) => (
            <li key={uid}>
              <Link href={mailUrl("/message", { folder, uid })} className="block px-4 py-3 hover:bg-muted">
                <span className={`flex items-center gap-2 ${seen ? "" : "font-semibold"}`}>
                  {!seen && (
                    <span className="size-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400">
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{person}</span>
                  <LocalTime date={date} className="text-xs font-normal text-muted-foreground" />
                </span>
                <span className="block truncate text-sm text-muted-foreground">{subject}</span>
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
      <Link
        href="/compose"
        aria-label="New message"
        className={cn(buttonVariants(), "fixed right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] size-14 rounded-full shadow-lg")}
      >
        <PenLineIcon className="size-6" />
      </Link>
    </>
  );
}
