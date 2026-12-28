import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { decrypt, encrypt } from "./crypto.ts";

export type Account = {
  email: string;
  password_enc: string;
  last_uid: number | null;
  uid_validity: string | null;
  needs_login: number;
};

// Next can load this module more than once, so the connection lives on globalThis.
const globals = globalThis as typeof globalThis & { cowappDb?: DatabaseSync };

export function db() {
  if (!globals.cowappDb) {
    const dir = process.env.DATA_DIR ?? "data";
    mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
    const database = new DatabaseSync(join(/* turbopackIgnore: true */ dir, "cowapp.db"));
    database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS accounts (
        email TEXT PRIMARY KEY,
        password_enc TEXT NOT NULL,
        last_uid INTEGER,
        uid_validity TEXT,
        needs_login INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS subscriptions (
        endpoint TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
        keys TEXT NOT NULL,
        gone_since INTEGER
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    globals.cowappDb = database;
  }
  return globals.cowappDb;
}

export function getAccount(email: string) {
  return db().prepare("SELECT * FROM accounts WHERE email = ?").get(email) as Account | undefined;
}

function hasPassword(account: Account, password: string) {
  try {
    return decrypt(account.password_enc) === password;
  } catch {
    return false;
  }
}

/** Saves the password. A changed one signs out all other devices, because one of them may be a thief's. */
export function saveAccount(email: string, password: string, currentTokenHash = "") {
  const encrypted = encrypt(password);
  const account = getAccount(email);
  if (account && !hasPassword(account, password)) {
    db().prepare("DELETE FROM sessions WHERE email = ? AND token_hash <> ?").run(email, currentTokenHash);
  }
  // Mail that arrived while signed out is not announced, so last_uid starts over.
  db()
    .prepare(
      `INSERT INTO accounts (email, password_enc) VALUES (?, ?)
       ON CONFLICT (email) DO UPDATE SET
         password_enc = excluded.password_enc,
         last_uid = CASE WHEN needs_login THEN NULL ELSE last_uid END,
         needs_login = 0`,
    )
    .run(email, encrypted);
}

export function markNeedsLogin(email: string) {
  db().prepare("UPDATE accounts SET needs_login = 1 WHERE email = ?").run(email);
}
