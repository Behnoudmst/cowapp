import { ArrowLeftIcon, PaperclipIcon, ReplyAllIcon, ReplyIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FloatingLink, FloatingLinks } from "@/components/floating-link";
import { LoadingPage } from "@/components/loading";
import { LocalTime } from "@/components/local-time";
import { MarkRead } from "@/components/mark-read";
import { MessageActions } from "@/components/message-actions";
import { MessageBody } from "@/components/message-body";
import { SenderAvatar } from "@/components/sender-avatar";
import { buttonVariants } from "@/components/ui/button";
import { getMessage } from "@/lib/imap";
import { formatSize, mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { otherRecipients } from "@/lib/reply";
import { withAccount } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function MessagePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingPage label="Loading message…" />}>
      <Message searchParams={searchParams} />
    </Suspense>
  );
}

async function Message({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const folder = textParam(params.folder) || "INBOX";
  const uid = numberParam(params.uid);
  if (!uid) notFound();
  const { account, message } = await withAccount(textParam(params.account), async (account) => ({
    account: account.email,
    message: await getMessage(account, folder, uid),
  }));
  if (!message) notFound();
  const back = textParam(params.all) ? "/" : mailUrl("/", { account, folder });

  return (
    <>
      {!message.seen && <MarkRead account={account} folder={folder} uid={uid} />}
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-1 bg-background px-2 py-2">
        <Link
          href={back}
          aria-label="Back"
          className={cn(buttonVariants({ variant: "ghost" }), "mr-auto size-11")}
        >
          <ArrowLeftIcon className="size-5" />
        </Link>
        <MessageActions
          key={`${account}:${folder}:${uid}`}
          account={account}
          folder={folder}
          uid={uid}
          folders={message.folders}
          back={back}
          forwardHref={mailUrl("/compose", { account, folder, uid, mode: "forward" })}
        />
      </header>
      <main className="flex-1 pb-28">
        <h1 className="px-4 text-2xl font-semibold text-balance break-words">{message.subject}</h1>
        <div className="flex gap-3 px-4 py-4 text-sm text-muted-foreground">
          <SenderAvatar name={message.from} />
          <div className="min-w-0 flex-1 space-y-0.5 break-words">
            <p className="text-base font-medium text-foreground">{message.from}</p>
            <p>To: {message.to}</p>
            {message.cc && <p>Cc: {message.cc}</p>}
            {message.date && <LocalTime date={message.date} full />}
          </div>
        </div>
        {message.attachments.length > 0 && (
          <ul aria-label="Attachments" className="flex flex-wrap gap-2 px-4 pb-4">
            {message.attachments.map(({ index, name, size }) => (
              <li key={index} className="max-w-full">
                <a
                  href={mailUrl("/attachment", { account, folder, uid, index })}
                  download
                  className={cn(buttonVariants({ variant: "outline" }), "h-11 max-w-full px-3")}
                >
                  <PaperclipIcon aria-hidden />
                  <span className="truncate">{name}</span>
                  <span className="text-muted-foreground">{formatSize(size)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <MessageBody key={`${account}:${folder}:${uid}`} html={message.html} text={message.text} />
      </main>
      <FloatingLinks>
        {otherRecipients(message, account) && (
          <FloatingLink
            href={mailUrl("/compose", { account, folder, uid, mode: "all" })}
            label="Reply all"
            icon={ReplyAllIcon}
            variant="secondary"
          />
        )}
        <FloatingLink href={mailUrl("/compose", { account, folder, uid })} label="Reply" icon={ReplyIcon} />
      </FloatingLinks>
    </>
  );
}
