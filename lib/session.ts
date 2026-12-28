import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type Account, db, getAccount, markNeedsLogin, saveAccount } from "./db.ts";
import { isLoginRejected } from "./imap.ts";
import { startWatcher, stopWatcher } from "./watcher.ts";

const COOKIE = "session";
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // the longest browsers allow

async function currentSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return undefined;
  // Stops prefetches here: they can read cookies, but not the clock or the database.
  await io();
  return db()
    .prepare("SELECT token_hash, email FROM sessions WHERE token_hash = ? AND expires_at > ?")
    .get(hash(token), Date.now()) as { token_hash: string; email: string } | undefined;
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function requireSession() {
  const session = await currentSession();
  const account = session && getAccount(session.email);
  if (!account || account.needs_login) redirect("/login");
  return { account, tokenHash: session.token_hash };
}

/** Runs mail work for the signed-in account and asks for a new sign-in if the password was changed. */
export async function withAccount<T>(run: (account: Account) => Promise<T>) {
  const { account } = await requireSession();
  try {
    return await run(account);
  } catch (error) {
    if (!isLoginRejected(error)) throw error;
    markNeedsLogin(account.email);
  }
  redirect("/login");
}

export async function createSession(email: string, password: string) {
  const existing = await currentSession();
  if (existing && existing.email !== email) await endSession();

  saveAccount(email, password, existing?.token_hash);

  // Signing in again on the same device keeps its session, and with it its notifications.
  if (existing?.email !== email) {
    const token = randomBytes(32).toString("base64url");
    db()
      .prepare("INSERT INTO sessions (token_hash, email, expires_at) VALUES (?, ?, ?)")
      .run(hash(token), email, Date.now() + MAX_AGE_SECONDS * 1000);
    (await cookies()).set(COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  }
  startWatcher(email);
}

export async function endSession() {
  const session = await currentSession();
  (await cookies()).delete(COOKIE);
  if (!session) return;
  db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(session.token_hash);
  const remaining = db().prepare("SELECT 1 FROM sessions WHERE email = ?").get(session.email);
  if (!remaining) {
    stopWatcher(session.email);
    db().prepare("DELETE FROM accounts WHERE email = ?").run(session.email);
  }
}
