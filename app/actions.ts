"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, findAccount } from "@/lib/db";
import { createClient, isLoginRejected, markMessageRead } from "@/lib/imap";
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

/** Does not refresh the page: that would download the open message a second time. */
export async function markRead(email: string, folder: string, uid: number) {
  if (typeof email !== "string" || typeof folder !== "string" || !Number.isSafeInteger(uid) || uid < 1) return;
  await withAccount(email, (account) => markMessageRead(account, folder, uid));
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
  if (files.reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENT_BYTES) {
    return { error: "Attachments can be 25 MB in total." };
  }

  const mail = {
    to,
    cc,
    subject: text(formData, "subject"),
    text: text(formData, "body"),
    inReplyTo: text(formData, "inReplyTo") || undefined,
    references: text(formData, "references") || undefined,
    attachments: await Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        contentType: file.type || undefined,
        content: Buffer.from(await file.arrayBuffer()),
      })),
    ),
  };

  const { accounts } = await requireSession();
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
