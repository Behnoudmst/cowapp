import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  type Account,
  db,
  deleteUnused,
  findAccount,
  getSessionAccounts,
  linkAccount,
  markNeedsLogin,
  saveAccount,
  unlinkAccount,
} from "./db.ts";
import { isLoginRejected } from "./imap.ts";
import { mailUrl } from "./params.ts";
import { startWatcher, stopWatcher } from "./watcher.ts";

const COOKIE = "session";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // the longest browsers allow

async function currentTokenHash() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return undefined;
  // Stops prefetches here: they can read cookies, but not the clock or the database.
  await io();
  return hash(token);
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function signInUrl(email: string) {
  return mailUrl("/login", { email });
}

/** The inboxes of this device, or an empty list when nobody is signed in. */
export async function sessionAccounts() {
  const tokenHash = await currentTokenHash();
  return tokenHash ? getSessionAccounts(tokenHash) : [];
}

export async function requireSession() {
  const tokenHash = await currentTokenHash();
  const accounts = tokenHash ? getSessionAccounts(tokenHash) : [];
  if (!tokenHash || accounts.length === 0) redirect("/login");
  return { accounts, tokenHash };
}

/**
 * Runs mail work for one of this device's inboxes and asks for a new sign-in if its password was changed.
 */
export async function withAccount<T>(email: string, run: (account: Account) => Promise<T>) {
  const { accounts } = await requireSession();
  const account = findAccount(accounts, email);
  if (!account) redirect("/");
  if (account.needs_login) redirect(signInUrl(account.email));
  try {
    return await run(account);
  } catch (error) {
    if (!isLoginRejected(error)) throw error;
    markNeedsLogin(account.email);
  }
  redirect(signInUrl(account.email));
}

/** Adds the inbox to this device. Its session, and with it its notifications, stays the same. */
export async function addAccount(email: string, password: string) {
  const current = await currentTokenHash();
  const existing = current && getSessionAccounts(current).length > 0 ? current : undefined;
  const token = randomBytes(32).toString("base64url");
  const tokenHash = existing ?? hash(token);

  saveAccount(email, password, tokenHash);
  if (!existing) {
    db()
      .prepare("INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)")
      .run(tokenHash, Date.now() + MAX_AGE_SECONDS * 1000);
  }
  linkAccount(tokenHash, email);
  cleanUp();
  startWatcher(email);

  if (!existing) {
    (await cookies()).set(COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  }
}

export async function removeAccount(email: string) {
  const { tokenHash } = await requireSession();
  unlinkAccount(tokenHash, email);
  cleanUp();
}

export async function endSession() {
  const tokenHash = await currentTokenHash();
  (await cookies()).delete(COOKIE);
  if (!tokenHash) return;
  db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  cleanUp();
}

function cleanUp() {
  for (const email of deleteUnused()) stopWatcher(email);
}
