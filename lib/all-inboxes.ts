import { type Account, markNeedsLogin } from "./db.ts";
import { getMailbox, isLoginRejected, PAGE_SIZE } from "./imap.ts";

// shortcut: page n loads n pages from every inbox, so the combined list ends after 20 pages (1,000 emails).
// Older mail is in the single inboxes. Remember a position per inbox if people need to go further.
const LAST_PAGE = 19;

type Message = Awaited<ReturnType<typeof getMailbox>>["messages"][number];
export type ListedMessage = Message & { account: string };

/** Takes the newest messages of every inbox, up to and including this page, and returns this page. */
export function mergeInboxes(inboxes: { account: string; messages: Message[]; hasOlder: boolean }[], page: number) {
  const end = (page + 1) * PAGE_SIZE;
  const messages: ListedMessage[] = inboxes
    .flatMap(({ account, messages }) => messages.map((message) => ({ ...message, account })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.uid - a.uid);
  return {
    messages: messages.slice(page * PAGE_SIZE, end),
    hasOlder: messages.length > end || inboxes.some(({ hasOlder }) => hasOlder),
  };
}

/** One failing inbox does not hide the others: it is named in `unreachable`, or marked for a new sign-in. */
export async function getAllInboxes(accounts: Account[], requestedPage: number, search: string) {
  const page = Math.min(requestedPage, LAST_PAGE);
  const usable = accounts.filter((account) => !account.needs_login);
  const results = await Promise.allSettled(
    usable.map(async (account) => ({
      account: account.email,
      ...(await getMailbox(account, "INBOX", 0, search, (page + 1) * PAGE_SIZE)),
    })),
  );

  const unreachable: string[] = [];
  const needsLogin = accounts.filter((account) => account.needs_login).map(({ email }) => email);
  results.forEach((result, index) => {
    if (result.status === "fulfilled") return;
    const { email } = usable[index];
    if (isLoginRejected(result.reason)) {
      markNeedsLogin(email);
      needsLogin.push(email);
    } else {
      console.error("Loading an inbox failed:", (result.reason as Error).message);
      unreachable.push(email);
    }
  });
  if (unreachable.length > 0 && unreachable.length === usable.length) throw new Error("No inbox could be loaded");

  const loaded = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const { messages, hasOlder } = mergeInboxes(loaded, page);
  return { messages, hasOlder: hasOlder && page < LAST_PAGE, needsLogin, unreachable };
}
