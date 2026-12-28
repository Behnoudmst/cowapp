import type { ImapFlow } from "imapflow";
import { decrypt } from "./crypto.ts";
import { db, deleteUnused, getAccount, markNeedsLogin } from "./db.ts";
import { createClient, isLoginRejected } from "./imap.ts";
import { mailUrl } from "./params.ts";
import { sendPush } from "./push.ts";

const MAX_RETRY_DELAY = 60_000;

const globals = globalThis as typeof globalThis & { cowappWatchers?: Map<string, () => void> };
const watchers = (globals.cowappWatchers ??= new Map());

/** IMAP answers "10:*" with the newest message even when its UID is below 10. */
export function onlyNewer<T extends { uid: number }>(messages: T[], lastUid: number) {
  return messages.filter(({ uid }) => uid > lastUid).sort((a, b) => a.uid - b.uid);
}

function saveProgress(email: string, uid: number, uidValidity: string) {
  db()
    .prepare("UPDATE accounts SET last_uid = ?, uid_validity = ? WHERE email = ?")
    .run(uid, uidValidity, email);
}

export async function notifyNewMail(client: ImapFlow, email: string, notify: typeof sendPush = sendPush) {
  const account = getAccount(email);
  const mailbox = client.mailbox;
  if (!account || !mailbox) return;

  const uidValidity = String(mailbox.uidValidity);
  if (account.last_uid === null || account.uid_validity !== uidValidity) {
    saveProgress(email, mailbox.uidNext - 1, uidValidity);
    return;
  }
  if (mailbox.exists === 0) return;

  const found = await client.fetchAll(
    `${account.last_uid + 1}:*`,
    { uid: true, envelope: true, flags: true },
    { uid: true },
  );
  for (const { uid, envelope, flags } of onlyNewer(found, account.last_uid)) {
    if (!flags?.has("\\Seen")) {
      const sender = envelope?.from?.[0];
      await notify(email, {
        title: (sender?.name || sender?.address || "New email").slice(0, 100),
        body: (envelope?.subject || "(no subject)").slice(0, 200),
        url: mailUrl("/message", { account: email, folder: "INBOX", uid }),
        tag: `${email}-${uidValidity}-${uid}`,
      });
    }
    saveProgress(email, uid, uidValidity);
  }
}

export function stopWatcher(email: string) {
  watchers.get(email)?.();
  watchers.delete(email);
}

export function startWatcher(email: string) {
  stopWatcher(email);
  let stopped = false;
  let retryDelay = 1000;
  let retryTimer: NodeJS.Timeout | undefined;
  let client: ImapFlow | undefined;

  async function connect() {
    const account = getAccount(email);
    if (stopped || !account) return;

    let ended = false;
    const retry = () => {
      if (stopped || ended) return;
      ended = true;
      retryTimer = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
    };

    try {
      // The default 15 s pause before IDLE would delay notifications for mail arriving close together.
      const connection = createClient(email, decrypt(account.password_enc), {
        autoIdleDelay: 250,
        maxIdleTime: 4 * 60_000,
      });
      client = connection;
      connection.on("close", retry);

      // One check at a time, so a burst of mail never notifies twice.
      let checks = Promise.resolve();
      const check = () => {
        checks = checks
          .then(() => (stopped ? undefined : notifyNewMail(connection, email)))
          .catch((error) => {
            console.error("Checking for new mail failed:", error.message);
            connection.close();
          });
      };

      await connection.connect();
      await connection.mailboxOpen("INBOX", { readOnly: true });
      retryDelay = 1000;
      connection.on("exists", check);
      check();
    } catch (error) {
      client?.close();
      if (stopped) return;
      if (isLoginRejected(error)) {
        ended = true;
        clearTimeout(retryTimer);
        markNeedsLogin(email);
        await sendPush(email, {
          title: "Sign in again",
          body: "The mail server no longer accepts the password for this inbox.",
          url: mailUrl("/login", { email }),
          tag: `${email}-login`,
        });
      } else {
        console.error("Watching the inbox failed:", (error as Error).message);
        retry();
      }
    }
  }

  watchers.set(email, () => {
    stopped = true;
    clearTimeout(retryTimer);
    client?.close();
  });
  void connect();
}

export function startAllWatchers() {
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  deleteUnused();
  const accounts = db().prepare("SELECT email FROM accounts WHERE needs_login = 0").all();
  for (const { email } of accounts) startWatcher(email as string);
}
