import { MailIcon, MailsIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { mailUrl } from "@/lib/params";
import { cn } from "@/lib/utils";

/** Only what the browser may know about an account. */
export type Inbox = { email: string; needsLogin: boolean };

type Props = { inboxes: Inbox[]; current: string; onNavigate: () => void };

export function InboxList({ inboxes, current, onNavigate }: Props) {
  const row = (selected: boolean) => ({
    onClick: onNavigate,
    "aria-current": selected ? ("page" as const) : undefined,
    className: cn(
      buttonVariants({ variant: selected ? "secondary" : "ghost" }),
      "h-12 justify-start gap-3 px-3 text-base",
    ),
  });

  return (
    <nav aria-label="Inboxes" className="flex flex-col px-2">
      {inboxes.length > 1 && (
        <Link href="/" {...row(current === "")}>
          <MailsIcon aria-hidden className="size-5" />
          All inboxes
        </Link>
      )}
      {inboxes.map(({ email, needsLogin }) => (
        <Link
          key={email}
          href={needsLogin ? mailUrl("/login", { email }) : mailUrl("/", { account: email })}
          {...row(email === current)}
        >
          <MailIcon aria-hidden className="size-5" />
          <span className="min-w-0 flex-1 truncate text-left">{email}</span>
          {needsLogin && <span className="text-sm text-destructive">Sign in again</span>}
        </Link>
      ))}
      <Link href="/login" {...row(false)}>
        <PlusIcon aria-hidden className="size-5" />
        Add inbox
      </Link>
    </nav>
  );
}
