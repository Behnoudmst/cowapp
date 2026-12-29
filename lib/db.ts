import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { decrypt, encrypt } from "./crypto.ts";

export type Account = {
  email: string;
  /** Shown next to the address in sent mail. Empty when not chosen. */
  name: string;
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
        needs_login INTEGER NOT NULL DEFAULT 0,
        name TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS session_accounts (
        token_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
        email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
        PRIMARY KEY (token_hash, email)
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
    if (!database.prepare("SELECT 1 FROM pragma_table_info('accounts') WHERE name = 'name'").get()) {
      database.exec("ALTER TABLE accounts ADD COLUMN name TEXT NOT NULL DEFAULT ''");
    }
    // Sessions used to hold one account each. The column is dropped in place, because replacing the table
    // would also delete every push subscription that belongs to it.
    if (database.prepare("SELECT 1 FROM pragma_table_info('sessions') WHERE name = 'email'").get()) {
      database.exec(`
        BEGIN;
        INSERT INTO session_accounts (token_hash, email) SELECT token_hash, email FROM sessions;
        ALTER TABLE sessions DROP COLUMN email;
        COMMIT;
      `);
    }
    globals.cowappDb = database;
  }
  return globals.cowappDb;
}

export function getAccount(email: string) {
  return db().prepare("SELECT * FROM accounts WHERE email = ?").get(email) as Account | undefined;
}

/** The inboxes this device is signed in to, in the order they were added. */
export function getSessionAccounts(tokenHash: string) {
  return db()
    .prepare(
      `SELECT accounts.* FROM session_accounts
       JOIN accounts USING (email) JOIN sessions USING (token_hash)
       WHERE token_hash = ? AND expires_at > ? ORDER BY session_accounts.rowid`,
    )
    .all(tokenHash, Date.now()) as Account[];
}

/**
 * Finds the inbox a request asks for. The address comes from the browser, so it is only looked up among the
 * device's own inboxes. Without an address the choice is only clear when there is a single one.
 */
export function findAccount(accounts: Account[], email: string) {
  return email || accounts.length > 1 ? accounts.find((account) => account.email === email) : accounts[0];
}

export function linkAccount(tokenHash: string, email: string) {
  db().prepare("INSERT OR IGNORE INTO session_accounts (token_hash, email) VALUES (?, ?)").run(tokenHash, email);
}

export function unlinkAccount(tokenHash: string, email: string) {
  db().prepare("DELETE FROM session_accounts WHERE token_hash = ? AND email = ?").run(tokenHash, email);
}

/** Deletes sessions without an inbox, then inboxes without a session. Returns the deleted inboxes. */
export function deleteUnused() {
  db().exec("DELETE FROM sessions WHERE token_hash NOT IN (SELECT token_hash FROM session_accounts)");
  return db()
    .prepare("DELETE FROM accounts WHERE email NOT IN (SELECT email FROM session_accounts) RETURNING email")
    .all()
    .map(({ email }) => email as string);
}

function hasPassword(account: Account, password: string) {
  try {
    return decrypt(account.password_enc) === password;
  } catch {
    return false;
  }
}

/** Saves the password. A changed one removes the inbox from all other devices, because one may be a thief's. */
export function saveAccount(email: string, password: string, currentTokenHash = "") {
  const encrypted = encrypt(password);
  const account = getAccount(email);
  if (account && !hasPassword(account, password)) {
    db().prepare("DELETE FROM session_accounts WHERE email = ? AND token_hash <> ?").run(email, currentTokenHash);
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

export function saveSenderName(email: string, name: string) {
  const clean = name.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, 100);
  db().prepare("UPDATE accounts SET name = ? WHERE email = ?").run(clean, email);
}

export function markNeedsLogin(email: string) {
  db().prepare("UPDATE accounts SET needs_login = 1 WHERE email = ?").run(email);
}
