import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { ImapFlow } from "imapflow";
import { decrypt, encrypt } from "./crypto.ts";
import { mergeInboxes } from "./all-inboxes.ts";
import {
  db,
  deleteUnused,
  findAccount,
  getAccount,
  getSessionAccounts,
  linkAccount,
  markNeedsLogin,
  saveAccount,
  saveSenderName,
  unlinkAccount,
} from "./db.ts";
import { htmlToText, isLoginRejected, openWithMessage } from "./imap.ts";
import { deliver, isPushEndpoint, sendPush } from "./push.ts";
import { allowAttempt, clearAttempts } from "./rate-limit.ts";
import { buildForward, buildReply, otherRecipients } from "./reply.ts";
import { invalidRecipients, senderOf } from "./smtp.ts";
import { notifyNewMail } from "./watcher.ts";

process.env.ENCRYPTION_KEY = "test-key-that-is-at-least-32-characters-long";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "cowapp-test-"));

const inOneHour = Date.now() + 60 * 60 * 1000;

function addSession(hash: string, ...emails: string[]) {
  db().prepare("INSERT INTO sessions VALUES (?, ?)").run(hash, inOneHour);
  for (const email of emails) linkAccount(hash, email);
}

// First, because it prepares the database file that all tests share.
test("a database from before several inboxes keeps its sessions and notifications", () => {
  const old = new DatabaseSync(join(process.env.DATA_DIR!, "cowapp.db"));
  old.exec(`
    CREATE TABLE accounts (email TEXT PRIMARY KEY, password_enc TEXT NOT NULL, last_uid INTEGER, uid_validity TEXT,
      needs_login INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
    CREATE TABLE subscriptions (endpoint TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE, keys TEXT NOT NULL, gone_since INTEGER);
    INSERT INTO accounts (email, password_enc) VALUES ('old@example.com', '');
    INSERT INTO sessions VALUES ('old', 'old@example.com', ${inOneHour});
    INSERT INTO subscriptions VALUES ('old', 'old', '{}', NULL);
  `);
  old.close();

  const check = () => {
    assert.deepEqual(getSessionAccounts("old").map(({ email }) => email), ["old@example.com"]);
    assert.ok(db().prepare("SELECT 1 FROM subscriptions WHERE endpoint = 'old'").get());
    assert.equal(getAccount("old@example.com")?.name, "");
  };
  check();
  db().close();
  delete (globalThis as { cowappDb?: DatabaseSync }).cowappDb;
  check();
  db().exec("DELETE FROM sessions");
});

test("inboxes can be added and removed one by one", () => {
  saveAccount("one@example.com", "pw");
  saveAccount("two@example.com", "pw");
  addSession("phone", "two@example.com", "one@example.com");
  addSession("tablet", "two@example.com");
  const emails = (hash: string) => getSessionAccounts(hash).map(({ email }) => email);
  assert.deepEqual(emails("phone"), ["two@example.com", "one@example.com"]);

  unlinkAccount("phone", "two@example.com");
  assert.ok(!deleteUnused().includes("two@example.com"), "still used by the tablet");
  assert.deepEqual(emails("phone"), ["one@example.com"]);
  unlinkAccount("phone", "one@example.com");
  assert.ok(deleteUnused().includes("one@example.com"));
  assert.equal(db().prepare("SELECT 1 FROM sessions WHERE token_hash = 'phone'").get(), undefined);
  db().prepare("UPDATE sessions SET expires_at = 0 WHERE token_hash = 'tablet'").run();
  assert.deepEqual(emails("tablet"), [], "an expired session has no inboxes");
});

test("a device can only open its own inboxes", () => {
  for (const email of ["mine@example.com", "also-mine@example.com", "stranger@example.com"]) saveAccount(email, "pw");
  addSession("one", "mine@example.com");
  addSession("two", "mine@example.com", "also-mine@example.com");
  addSession("stranger", "stranger@example.com");
  const find = (hash: string, email: string) => findAccount(getSessionAccounts(hash), email)?.email;

  assert.equal(find("two", "also-mine@example.com"), "also-mine@example.com");
  assert.equal(find("one", "stranger@example.com"), undefined);
  assert.equal(find("two", "stranger@example.com"), undefined);
  assert.equal(find("one", ""), "mine@example.com");
  assert.equal(find("two", ""), undefined, "unclear which inbox is meant");
  assert.equal(find("unknown", ""), undefined);
});

test("all inboxes are merged by date, page by page", () => {
  const inbox = (account: string, count: number, minute: number, hasOlder = false) => ({
    account,
    hasOlder,
    messages: Array.from({ length: count }, (_, index) => ({
      uid: count - index,
      person: "",
      subject: "",
      seen: true,
      date: new Date(Date.UTC(2026, 0, 1) - (index * 2 + minute) * 60_000).toISOString(),
    })),
  });
  const first = mergeInboxes([inbox("a", 40, 0), inbox("b", 40, 1)], 0);
  assert.deepEqual(first.messages.slice(0, 4).map(({ account }) => account), ["a", "b", "a", "b"]);
  assert.equal(first.messages.length, 50);
  assert.ok(first.hasOlder);
  const second = mergeInboxes([inbox("a", 40, 0), inbox("b", 40, 1)], 1);
  assert.equal(second.messages.length, 30);
  assert.ok(second.messages[0].date < first.messages[49].date);
  assert.ok(!second.hasOlder);
  assert.ok(mergeInboxes([inbox("a", 50, 0, true)], 0).hasOlder);
});

test("a push reaches the device for each inbox and names it only when there are several", async () => {
  saveAccount("x@example.com", "pw");
  saveAccount("y@example.com", "pw");
  addSession("both", "x@example.com", "y@example.com");
  addSession("single", "x@example.com");
  for (const hash of ["both", "single"]) {
    db().prepare("INSERT INTO subscriptions (endpoint, token_hash, keys) VALUES (?, ?, '{}')").run(hash, hash);
  }
  const push = async (email: string) => {
    const sent: Record<string, string> = {};
    await sendPush(email, { title: "", body: "Hi", url: "", tag: "" }, async ({ endpoint }, payload) => {
      sent[endpoint] = JSON.parse(payload).body;
    });
    return sent;
  };
  assert.deepEqual(await push("x@example.com"), { both: "Hi\nx@example.com", single: "Hi" });
  assert.deepEqual(await push("y@example.com"), { both: "Hi\ny@example.com" });
  db().exec("DELETE FROM sessions");
});

test("passwords survive encryption, and tampering is detected", () => {
  const encrypted = encrypt("pässword");
  assert.equal(decrypt(encrypted), "pässword");
  const bytes = Buffer.from(encrypted, "base64");
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => decrypt(bytes.toString("base64")), isLoginRejected, "asks for a new sign-in");
});

test("a changed password removes the inbox from other devices only", () => {
  const email = "thief@example.com";
  const sessions = () =>
    db().prepare("SELECT token_hash FROM session_accounts WHERE email = ? ORDER BY token_hash").all(email).map((row) => row.token_hash);

  saveAccount(email, "old");
  saveAccount("other@example.com", "pw");
  addSession("owner", email);
  addSession("thief", email, "other@example.com");
  saveAccount(email, "old");
  assert.deepEqual(sessions(), ["owner", "thief"], "the same password keeps everyone signed in");
  saveAccount(email, "new", "owner");
  assert.deepEqual(sessions(), ["owner"]);
  assert.deepEqual(getSessionAccounts("thief").map((account) => account.email), ["other@example.com"]);
  saveAccount(email, "newer");
  assert.deepEqual(sessions(), [], "a new device keeps none of the old ones");
});

test("mail missed while signed out is not announced", () => {
  const email = "away@example.com";
  saveAccount(email, "old");
  db().prepare("UPDATE accounts SET last_uid = 7 WHERE email = ?").run(email);
  saveAccount(email, "old");
  assert.equal(getAccount(email)?.last_uid, 7, "adding a device misses nothing");
  markNeedsLogin(email);
  saveAccount(email, "new");
  assert.equal(getAccount(email)?.last_uid, null);
  assert.equal(getAccount(email)?.needs_login, 0);
});

test("recipients without a full address are reported", () => {
  assert.deepEqual(invalidRecipients('"Smith, John" <j@x.com>; k@x.com,'), []);
  assert.deepEqual(invalidRecipients(""), []);
  assert.deepEqual(invalidRecipients("anna, ben@x.com, carl@"), ["anna", "carl@"]);
  assert.deepEqual(invalidRecipients("a@x.com b@x.com"), ["a@x.com b@x.com"]);
});

test("each new message notifies exactly once", async () => {
  const email = "anna@example.com";
  db().prepare("INSERT INTO accounts (email, password_enc) VALUES (?, '')").run(email);
  let uids = [1, 2, 3];
  let uidValidity = BigInt(1);
  const seen = new Set<number>();
  // Like a real server, "n:*" always returns the newest message.
  const client = {
    get mailbox() {
      return { uidValidity, uidNext: Math.max(...uids) + 1, exists: uids.length };
    },
    fetchAll: async (range: string) => {
      const first = Math.min(parseInt(range), Math.max(...uids));
      return uids
        .filter((uid) => uid >= first)
        .map((uid) => ({ uid, flags: new Set(seen.has(uid) ? ["\\Seen"] : []) }));
    },
  } as unknown as ImapFlow;
  const check = async () => {
    const urls: string[] = [];
    await notifyNewMail(client, email, async (_, { url }) => void urls.push(url));
    return urls.map((url) => Number(url.split("uid=")[1]));
  };

  assert.deepEqual(await check(), [], "existing mail is not announced on first sign-in");
  assert.deepEqual(await check(), [], "nothing new");
  uids = [1, 2, 3, 5, 4];
  assert.deepEqual(await check(), [4, 5]);
  assert.deepEqual(await check(), []);
  uids.push(6, 7);
  seen.add(6);
  assert.deepEqual(await check(), [7], "mail already read elsewhere is skipped");
  uids = [1, 2];
  uidValidity = BigInt(2);
  assert.deepEqual(await check(), [], "a rebuilt mailbox starts over");
  assert.equal(getAccount(email)?.last_uid, 2);
});

test("only real push services are accepted", () => {
  assert.ok(isPushEndpoint("https://web.push.apple.com/abc"));
  assert.ok(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(!isPushEndpoint("http://fcm.googleapis.com/abc"));
  assert.ok(!isPushEndpoint("https://fcm.googleapis.com.evil.com/abc"));
  assert.ok(!isPushEndpoint("https://fcm.googleapis.com:8443/abc"));
  assert.ok(!isPushEndpoint("https://localhost/abc"));
  assert.ok(!isPushEndpoint("nonsense"));
});

test("a push answered with 410 is retried, and only a lasting 410 removes the device", async () => {
  db().prepare("INSERT INTO accounts (email, password_enc) VALUES ('p@example.com', '')").run();
  db().prepare("INSERT INTO sessions VALUES ('hash', 0)").run();
  db().prepare("INSERT INTO subscriptions (endpoint, token_hash, keys) VALUES ('e', 'hash', '{}')").run();
  const row = () =>
    db().prepare("SELECT gone_since FROM subscriptions").get() as { gone_since: number | null } | undefined;
  const gone = async () => {
    throw Object.assign(new Error("gone"), { statusCode: 410 });
  };

  let calls = 0;
  await deliver({ endpoint: "e", keys: "{}" }, "", () => (++calls === 1 ? gone() : Promise.resolve()), [0, 0]);
  assert.equal(calls, 2);
  assert.equal(row()?.gone_since, null);

  await deliver({ endpoint: "e", keys: "{}" }, "", gone, []);
  assert.ok(row()?.gone_since);
  db().prepare("UPDATE subscriptions SET gone_since = ?").run(Date.now() - 25 * 60 * 60 * 1000);
  await deliver({ endpoint: "e", keys: "{}" }, "", gone, []);
  assert.equal(row(), undefined);
});

test("replies stay in the conversation", () => {
  const original = {
    subject: "Invoice",
    from: "Anna <anna@example.com>",
    fromAddress: "anna@example.com",
    replyTo: "",
    to: "ben@example.com",
    text: "Hello\nBen\n",
    messageId: "<2@x>",
    references: ["<1@x>"],
  };
  const reply = buildReply(original, "ben@example.com");
  assert.equal(reply.to, "Anna <anna@example.com>");
  assert.equal(reply.subject, "Re: Invoice");
  assert.equal(reply.inReplyTo, "<2@x>");
  assert.equal(reply.references, "<1@x> <2@x>");
  assert.match(reply.text, /> Hello\n> Ben$/);
  assert.equal(buildReply({ ...original, subject: "RE: Invoice" }, "").subject, "RE: Invoice");
  assert.equal(buildReply(original, "anna@example.com").to, "ben@example.com");
});

test("replying to all keeps everyone but yourself, once each", () => {
  const original = {
    subject: "Plan",
    from: "Anna <anna@example.com>",
    fromAddress: "anna@example.com",
    replyTo: "",
    to: '"Smith, John" <john@example.com>, BEN@example.com, anna@example.com',
    cc: "john@example.com, Carl <carl@example.com>",
    text: "Hi",
    references: [],
  };
  const reply = buildReply(original, "ben@example.com", true);
  assert.equal(reply.to, "Anna <anna@example.com>");
  assert.equal(reply.cc, '"Smith, John" <john@example.com>, "Carl" <carl@example.com>');
  assert.deepEqual(invalidRecipients(reply.cc), []);
  assert.equal(buildReply(original, "ben@example.com").cc, "", "a plain reply goes to the sender only");

  const own = { ...original, fromAddress: "ben@example.com", to: "john@example.com", cc: "carl@example.com" };
  assert.equal(buildReply(own, "ben@example.com", true).to, "john@example.com");
  assert.equal(buildReply(own, "ben@example.com", true).cc, "carl@example.com");
  assert.equal(otherRecipients({ ...original, to: "ben@example.com", cc: "" }, "ben@example.com"), "");
});

test("a forwarded message names its sender and starts a new conversation", () => {
  const original = {
    subject: "Invoice",
    from: "Anna <anna@example.com>",
    replyTo: "",
    to: "ben@example.com",
    date: "2026-12-28T10:00:00.000Z",
    text: "Hello\n",
    messageId: "<2@x>",
    references: ["<1@x>"],
  };
  const forward = buildForward(original);
  assert.equal(forward.to, "");
  assert.equal(forward.subject, "Fwd: Invoice");
  assert.equal(forward.inReplyTo + forward.references, "");
  assert.match(forward.text, /From: Anna <anna@example.com>\nDate: Mon, 28 Dec 2026 10:00:00 GMT\nSubject: Invoice\nTo: ben@example.com\n\nHello$/);
  assert.equal(buildForward({ ...original, subject: "FW: Invoice" }).subject, "FW: Invoice");
});

test("a sender name is kept when signing in again", () => {
  const email = "named@example.com";
  saveAccount(email, "x");
  assert.equal(senderOf(getAccount(email)!), email);
  saveSenderName(email, "  Ben\r\nBcc: thief@example.com ");
  saveAccount(email, "y");
  assert.deepEqual(senderOf(getAccount(email)!), { name: "Ben Bcc: thief@example.com", address: email });
});

test("HTML-only mail can be quoted, without its images", async () => {
  assert.equal(await htmlToText('<p>Grüße</p><img src="data:image/png;base64,AAAA"><p>Ben</p>'), "Grüße\n\nBen");
});

test("sign-in attempts are limited until the window passes", () => {
  assert.ok(allowAttempt("a", 2, 0));
  assert.ok(allowAttempt("a", 2, 1));
  assert.ok(!allowAttempt("a", 2, 2));
  assert.ok(allowAttempt("a", 2, 16 * 60_000));
  clearAttempts("a");
});

test("a message that was moved elsewhere is noticed before it is changed", async () => {
  const client = {
    mailboxOpen: async () => ({}),
    fetchOne: async (uid: string) => (uid === "7" ? { uid: 7 } : false),
  } as unknown as ImapFlow;
  assert.equal(await openWithMessage(client, "INBOX", 7), true);
  assert.equal(await openWithMessage(client, "INBOX", 8), false);
});
