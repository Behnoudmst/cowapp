"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type Account, db, findAccount, saveSenderName } from "@/lib/db";
import {
  createClient,
  deleteFromTrash,
  getAttachments,
  isLoginRejected,
  moveTo,
  setMessageRead,
} from "@/lib/imap";
import { mailUrl } from "@/lib/params";
import { isPushEndpoint } from "@/lib/push";
import { allowAttempt, clearAttempts } from "@/lib/rate-limit";
import { addAccount, endSession, removeAccount, requireSession, withAccount } from "@/lib/session";
import { invalidRecipients, sendMail } from "@/lib/smtp";

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

function text(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function signIn(_: string | null, formData: FormData): Promise<string | null> {
  const email = text(formData, "email").trim().toLowerCase();
  const password = text(formData, "password");
  if (!email || !password) return "Enter your email address and password.";

  // mailcow sees every attempt as coming from this server, so limits have to be applied here.
  const ip = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
  if (!allowAttempt(`ip:${ip}`, 20) || !allowAttempt(`email:${email}`, 5)) {
    return "Too many attempts. Wait 15 minutes and try again.";
  }

  const client = createClient(email, password);
  try {
    await client.connect();
  } catch (error) {
    if (isLoginRejected(error)) {
      return "Wrong email or password. If your mailbox uses two-factor sign-in, use an app password.";
    }
    console.error("Sign-in failed:", error);
    return "The mail server could not be reached. Try again in a moment.";
  } finally {
    client.close();
  }

  clearAttempts(`email:${email}`);
  await addAccount(email, password);
  redirect(mailUrl("/", { account: email }));
}

export async function signOut() {
  await endSession();
  redirect("/login");
}

export async function removeInbox(email: string) {
  await removeAccount(String(email));
  redirect("/");
}

export async function saveNames(formData: FormData) {
  const { accounts } = await requireSession();
  for (const { email } of accounts) saveSenderName(email, text(formData, `name:${email}`));
  redirect("/");
}

function isMessage(email: string, folder: string, uid: number) {
  return typeof email === "string" && typeof folder === "string" && Number.isSafeInteger(uid) && uid > 0;
}

/** Does not refresh the page: that would download the open message a second time. */
export async function markRead(email: string, folder: string, uid: number) {
  if (!isMessage(email, folder, uid)) return;
  await withAccount(email, (account) => setMessageRead(account, folder, uid, true));
}

const NOT_CHANGED = "Nothing was changed. The message may no longer be in this folder. Go back and check.";

/** This and the next two return what went wrong, or null. */
export async function markUnread(email: string, folder: string, uid: number) {
  if (!isMessage(email, folder, uid)) return NOT_CHANGED;
  return (await withAccount(email, (account) => setMessageRead(account, folder, uid, false))) ? null : NOT_CHANGED;
}

export async function moveMessage(email: string, folder: string, uid: number, target: string) {
  if (!isMessage(email, folder, uid) || typeof target !== "string") return NOT_CHANGED;
  return (await withAccount(email, (account) => moveTo(account, folder, uid, target))) ? null : NOT_CHANGED;
}

export async function deleteForever(email: string, folder: string, uid: number) {
  if (!isMessage(email, folder, uid)) return NOT_CHANGED;
  return (await withAccount(email, (account) => deleteFromTrash(account, folder, uid))) ? null : NOT_CHANGED;
}

/** The attachments of a forwarded message that were left ticked. Null if one of them could not be loaded. */
async function forwardedAttachments(formData: FormData, accounts: Account[]) {
  const indexes = formData.getAll("forwardIndex").map(Number);
  if (indexes.length === 0) return [];
  const account = findAccount(accounts, text(formData, "forwardAccount"));
  if (!account) return null;
  try {
    const found = await getAttachments(
      account,
      text(formData, "forwardFolder"),
      Number(text(formData, "forwardUid")),
      indexes,
    );
    return found.length === indexes.length ? found : null;
  } catch (error) {
    console.error("Loading forwarded attachments failed:", error);
    return null;
  }
}

export async function sendMessage(formData: FormData): Promise<{ error?: string; warning?: string }> {
  const to = text(formData, "to").trim();
  const cc = text(formData, "cc").trim();
  if (!to) return { error: "Add at least one recipient." };
  const invalid = [...invalidRecipients(to), ...invalidRecipients(cc)];
  if (invalid.length > 0) {
    return { error: `Not a full email address: ${invalid.join(", ")}. Separate addresses with commas.` };
  }

  const files = formData
    .getAll("attachments")
    .filter((file): file is File => file instanceof File && file.size > 0);
  const { accounts } = await requireSession();
  const forwarded = await forwardedAttachments(formData, accounts);
  if (!forwarded) return { error: "The original attachments could not be loaded, so nothing was sent. Try again." };
  if ([...files, ...forwarded].reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENT_BYTES) {
    return { error: "Attachments can be 25 MB in total." };
  }

  const mail = {
    to,
    cc,
    subject: text(formData, "subject"),
    text: text(formData, "body"),
    inReplyTo: text(formData, "inReplyTo") || undefined,
    references: text(formData, "references") || undefined,
    attachments: [
      ...forwarded.map(({ filename, contentType, content }) => ({ filename, contentType, content })),
      ...(await Promise.all(
        files.map(async (file) => ({
          filename: file.name,
          contentType: file.type || undefined,
          content: Buffer.from(await file.arrayBuffer()),
        })),
      )),
    ],
  };

  const account = findAccount(accounts, text(formData, "from"));
  if (!account || account.needs_login) return { error: "Sign in to this inbox again before sending from it." };
  try {
    return { warning: await sendMail(account, mail) };
  } catch (error) {
    console.error("Sending failed:", error);
    const reason = (error as { response?: string }).response ?? (error as Error).message;
    return { error: `Your message was not sent. ${reason}` };
  }
}

export async function subscribe(subscription: PushSubscriptionJSON) {
  const { tokenHash } = await requireSession();
  const { endpoint, keys } = subscription;
  if (
    typeof endpoint !== "string" ||
    !isPushEndpoint(endpoint) ||
    typeof keys?.p256dh !== "string" ||
    typeof keys.auth !== "string"
  ) {
    throw new Error("Unsupported push subscription");
  }
  db()
    .prepare(
      `INSERT INTO subscriptions (endpoint, token_hash, keys) VALUES (?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET token_hash = excluded.token_hash, keys = excluded.keys, gone_since = NULL`,
    )
    .run(endpoint, tokenHash, JSON.stringify({ p256dh: keys.p256dh, auth: keys.auth }));
}

export async function unsubscribe() {
  const { tokenHash } = await requireSession();
  db().prepare("DELETE FROM subscriptions WHERE token_hash = ?").run(tokenHash);
}
