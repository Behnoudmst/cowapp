import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ImapFlow } from "imapflow";
import { decrypt, encrypt } from "./crypto.ts";
import { db, getAccount, markNeedsLogin, saveAccount } from "./db.ts";
import { htmlToText, isLoginRejected } from "./imap.ts";
import { deliver, isPushEndpoint } from "./push.ts";
import { allowAttempt, clearAttempts } from "./rate-limit.ts";
import { buildReply } from "./reply.ts";
import { invalidRecipients } from "./smtp.ts";
import { notifyNewMail } from "./watcher.ts";

process.env.ENCRYPTION_KEY = "test-key-that-is-at-least-32-characters-long";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "cowapp-test-"));

test("passwords survive encryption, and tampering is detected", () => {
  const encrypted = encrypt("pässword");
  assert.equal(decrypt(encrypted), "pässword");
  const bytes = Buffer.from(encrypted, "base64");
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => decrypt(bytes.toString("base64")), isLoginRejected, "asks for a new sign-in");
});

test("a changed password signs out the other devices", () => {
  const email = "thief@example.com";
  const addSession = (hash: string) =>
    db().prepare("INSERT INTO sessions VALUES (?, ?, 0)").run(hash, email);
  const sessions = () =>
    db().prepare("SELECT token_hash FROM sessions WHERE email = ? ORDER BY token_hash").all(email).map((row) => row.token_hash);

  saveAccount(email, "old");
  addSession("owner");
  addSession("thief");
  saveAccount(email, "old");
  assert.deepEqual(sessions(), ["owner", "thief"], "the same password keeps everyone signed in");
  saveAccount(email, "new", "owner");
  assert.deepEqual(sessions(), ["owner"]);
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
  db().prepare("INSERT INTO sessions VALUES ('hash', 'p@example.com', 0)").run();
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
