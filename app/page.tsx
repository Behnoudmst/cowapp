import { InboxIcon, PenLineIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FloatingLink, FloatingLinks } from "@/components/floating-link";
import { FolderMenu } from "@/components/folder-menu";
import { LoadingList } from "@/components/loading";
import { MessageList } from "@/components/message-list";
import { Notifications } from "@/components/notifications";
import { RefreshButton } from "@/components/refresh-button";
import { SearchForm } from "@/components/search-form";
import { buttonVariants } from "@/components/ui/button";
import { getAllInboxes } from "@/lib/all-inboxes";
import { getMailbox } from "@/lib/imap";
import { mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { vapidKeys } from "@/lib/push";
import { requireSession, withAccount } from "@/lib/session";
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
  const { accounts } = await requireSession();
  const all = !textParam(params.account) && accounts.length > 1;
  const { account, folders, messages, hasOlder, needsLogin, unreachable } = all
    ? { account: "", folders: [], ...(await getAllInboxes(accounts, page, search)) }
    : await withAccount(textParam(params.account), async (current) => {
        const mailbox = await getMailbox(current, folder, page, search);
        return {
          ...mailbox,
          account: current.email,
          messages: mailbox.messages.map((message) => ({ ...message, account: current.email })),
          needsLogin: accounts.filter((item) => item.needs_login).map(({ email }) => email),
          unreachable: [],
        };
      });
  const inboxes = accounts.map(({ email }) => ({ email, needsLogin: needsLogin.includes(email) }));
  const place: Record<string, string> = all ? {} : { account, folder };
  const { publicKey } = vapidKeys();
  const EmptyIcon = search ? SearchXIcon : InboxIcon;
  const link = cn(buttonVariants({ variant: "outline" }), "h-11 px-4");

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-background px-2 py-2">
        <FolderMenu inboxes={inboxes} account={account} folders={folders} current={folder} publicKey={publicKey} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold">
            {all ? "All inboxes" : (folders.find(({ path }) => path === folder)?.name ?? folder)}
          </h1>
          {!all && accounts.length > 1 && <p className="truncate text-xs text-muted-foreground">{account}</p>}
        </div>
        <RefreshButton />
      </header>
      <main className="flex-1 pb-28">
        <div className="px-4 pb-3">
          <SearchForm key={`${account}:${folder}:${search}`} account={account} folder={folder} search={search} />
        </div>
        <Notifications publicKey={publicKey} promptOnly />
        {all && needsLogin.map((email) => (
          <p key={email} className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-muted py-1 pr-1 pl-4 text-sm">
            <span className="min-w-0 flex-1 truncate">{email}</span>
            <Link href={mailUrl("/login", { email })} className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-3 text-primary")}>
              Sign in again
            </Link>
          </p>
        ))}
        {unreachable.length > 0 && (
          <p role="status" className="mx-4 mb-3 rounded-xl bg-muted p-4 text-sm">
            Could not load {unreachable.join(", ")}. Try again in a moment.
          </p>
        )}
        {search && (
          <div className="flex items-center justify-between gap-2 pr-2 pl-4 text-sm text-muted-foreground">
            <p className="min-w-0 truncate">Results for “{search}”</p>
            <Link href={mailUrl("/", place)} className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-3 text-primary")}>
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
        <MessageList messages={messages} folder={folder} all={all} />
        {(page > 0 || hasOlder) && (
          <nav aria-label="Pages" className="flex justify-between p-4">
            {page > 0 && (
              <Link href={mailUrl("/", { ...place, q: search, page: page - 1 })} className={link}>
                Newer
              </Link>
            )}
            {hasOlder && (
              <Link
                href={mailUrl("/", { ...place, q: search, page: page + 1 })}
                className={`${link} ml-auto`}
              >
                Older
              </Link>
            )}
          </nav>
        )}
      </main>
      <FloatingLinks>
        <FloatingLink href={mailUrl("/compose", { account })} label="Compose" icon={PenLineIcon} />
      </FloatingLinks>
    </>
  );
}
