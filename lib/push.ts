import { setTimeout } from "node:timers/promises";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { db } from "./db.ts";
import { mailHost } from "./imap.ts";

const DAY = 24 * 60 * 60 * 1000;
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/;

/** The server posts to this URL, so only real push services are allowed. */
export function isPushEndpoint(endpoint: string) {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port } = new URL(endpoint);
  return protocol === "https:" && port === "" && PUSH_HOSTS.test(hostname);
}

export function vapidKeys() {
  const read = () =>
    db().prepare("SELECT value FROM settings WHERE key = 'vapid'").get() as { value: string } | undefined;
  if (!read()) {
    db()
      .prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid', ?)")
      .run(JSON.stringify(generateVAPIDKeys()));
  }
  return JSON.parse(read()!.value) as { publicKey: string; privateKey: string };
}

type Subscription = { endpoint: string; keys: string };

function send({ endpoint, keys }: Subscription, payload: string) {
  return sendNotification({ endpoint, keys: JSON.parse(keys) }, payload, {
    vapidDetails: { subject: `https://${mailHost()}`, ...vapidKeys() },
    urgency: "high",
    TTL: DAY / 1000,
    timeout: 10_000,
  });
}

/**
 * Google sometimes answers "gone" (410) for a subscription that is seconds old and works right after.
 * So failed pushes are retried, and a subscription is removed only after a full day of "gone".
 */
export async function deliver(
  subscription: Subscription,
  payload: string,
  sendOnce: typeof send | (() => Promise<unknown>) = send,
  retryDelays = [5_000, 30_000],
) {
  const { endpoint } = subscription;
  for (const delay of [0, ...retryDelays]) {
    await setTimeout(delay);
    try {
      await sendOnce(subscription, payload);
      db().prepare("UPDATE subscriptions SET gone_since = NULL WHERE endpoint = ?").run(endpoint);
      return;
    } catch (error) {
      const { statusCode, message } = error as { statusCode?: number; message: string };
      console.error("Push failed:", statusCode, message);
      if (statusCode === 404 || statusCode === 410) {
        const now = Date.now();
        db()
          .prepare("UPDATE subscriptions SET gone_since = COALESCE(gone_since, ?) WHERE endpoint = ?")
          .run(now, endpoint);
        db()
          .prepare("DELETE FROM subscriptions WHERE endpoint = ? AND gone_since < ?")
          .run(endpoint, now - DAY);
      }
    }
  }
}

export async function sendPush(
  email: string,
  notification: { title: string; body: string; url: string; tag: string },
  send: (subscription: Subscription, payload: string) => Promise<void> = deliver,
) {
  const subscriptions = db()
    .prepare(
      `SELECT endpoint, keys,
         (SELECT COUNT(*) FROM session_accounts WHERE token_hash = sessions.token_hash) AS inboxes
       FROM subscriptions JOIN sessions USING (token_hash) JOIN session_accounts USING (token_hash)
       WHERE email = ? AND expires_at > ?`,
    )
    .all(email, Date.now()) as (Subscription & { inboxes: number })[];
  // Not awaited: one slow or failing device must not hold up the others or the next email.
  for (const { endpoint, keys, inboxes } of subscriptions) {
    const body = inboxes > 1 ? `${notification.body}\n${email}` : notification.body;
    void send({ endpoint, keys }, JSON.stringify({ ...notification, body }));
  }
}
