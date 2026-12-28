import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { SenderAvatar } from "@/components/sender-avatar";
import type { ListedMessage } from "@/lib/all-inboxes";
import { mailUrl } from "@/lib/params";
import { cn } from "@/lib/utils";

type Props = { messages: ListedMessage[]; folder: string; all: boolean };

export function MessageList({ messages, folder, all }: Props) {
  return (
    <ul className="px-2">
      {messages.map(({ account, uid, person, subject, date, seen }) => (
        <li key={`${account}:${uid}`}>
          <Link
            href={mailUrl("/message", { account, folder, uid, all: all ? 1 : 0 })}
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
              {all && <span className="block truncate text-xs text-muted-foreground">{account}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
