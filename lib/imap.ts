import { ImapFlow, type ImapFlowOptions, type ListResponse } from "imapflow";
import { simpleParser, type AddressObject } from "mailparser";
import { decrypt } from "./crypto.ts";
import type { Account } from "./db.ts";

export const PAGE_SIZE = 50;
const FOLDER_ORDER = ["\\Inbox", "\\Drafts", "\\Sent", "\\Archive", "\\Junk", "\\Trash"];

export function mailHost() {
  const host = process.env.MAIL_HOST;
  if (!host) throw new Error("MAIL_HOST must be set to the mailcow hostname");
  return host;
}

export function createClient(email: string, password: string, options?: ImapFlowOptions) {
  const client = new ImapFlow({
    host: mailHost(),
    port: 993,
    secure: true,
    auth: { user: email, pass: password },
    logger: false,
    ...options,
  });
  // Without a listener, a dropped connection would crash the whole process.
  client.on("error", (error) => console.error("IMAP connection error:", error.message));
  return client;
}

export function isLoginRejected(error: unknown) {
  const { authenticationFailed, serverResponseCode } = error as {
    authenticationFailed?: boolean;
    serverResponseCode?: string;
  };
  // Dovecot answers UNAVAILABLE when its login backend is down, which says nothing about the password.
  return authenticationFailed === true && serverResponseCode !== "UNAVAILABLE";
}

// shortcut: one connection per request, reuse connections if browsing feels slow.
export async function withImap<T>(account: Account, run: (client: ImapFlow) => Promise<T>) {
  const client = createClient(account.email, decrypt(account.password_enc));
  try {
    await client.connect();
    return await run(client);
  } finally {
    client.logout().catch(() => client.close());
  }
}

async function listFolders(client: ImapFlow) {
  const rank = (folder: ListResponse) => {
    const index = FOLDER_ORDER.indexOf(folder.specialUse ?? "");
    return index === -1 ? FOLDER_ORDER.length : index;
  };
  const folders = await client.list();
  return folders
    .filter((folder) => !folder.flags.has("\\Noselect") && !folder.flags.has("\\NonExistent"))
    .sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path))
    .map(({ path, specialUse }) => ({ path, name: path === "INBOX" ? "Inbox" : path, specialUse }));
}

export type Folder = Awaited<ReturnType<typeof listFolders>>[number];

export function getMailbox(account: Account, folder: string, page: number, search: string, size = PAGE_SIZE) {
  return withImap(account, async (client) => {
    const folders = await listFolders(client);
    const showRecipient = folders.find(({ path }) => path === folder)?.specialUse === "\\Sent";
    const mailbox = await client.mailboxOpen(folder, { readOnly: true });

    let range: string;
    let hasOlder: boolean;
    if (search) {
      const uids = (await client.search({ text: search }, { uid: true })) || [];
      uids.sort((a, b) => b - a);
      range = uids.slice(page * size, (page + 1) * size).join(",");
      hasOlder = uids.length > (page + 1) * size;
    } else {
      const last = mailbox.exists - page * size;
      const first = Math.max(1, last - size + 1);
      range = last > 0 ? `${first}:${last}` : "";
      hasOlder = first > 1;
    }

    const found = range
      ? await client.fetchAll(
          range,
          { uid: true, envelope: true, flags: true, internalDate: true },
          { uid: Boolean(search) },
        )
      : [];
    const messages = found
      .sort((a, b) => b.uid - a.uid)
      .map(({ uid, envelope, flags, internalDate }) => {
        const person = (showRecipient ? envelope?.to : envelope?.from)?.[0];
        return {
          uid,
          person: person?.name || person?.address || "Unknown",
          subject: envelope?.subject || "(no subject)",
          date: new Date(internalDate ?? 0).toISOString(),
          seen: flags?.has("\\Seen") ?? false,
        };
      });
    return { folders, messages, hasOlder };
  });
}

async function parseMessage(account: Account, folder: string, uid: number) {
  const { folders, message } = await withImap(account, async (client) => {
    const folders = await listFolders(client);
    await client.mailboxOpen(folder, { readOnly: true });
    const message = await client.fetchOne(String(uid), { source: true, flags: true }, { uid: true });
    return { folders, message };
  });
  if (!message || !message.source) return null;
  // shortcut: the whole message is held in memory, stream parts if very large mail is common.
  return { folders, parsed: await simpleParser(message.source), seen: message.flags?.has("\\Seen") ?? false };
}

function addresses(field: AddressObject | AddressObject[] | undefined) {
  return [field ?? []].flat().map(({ text }) => text).join(", ");
}

export async function getMessage(account: Account, folder: string, uid: number) {
  const message = await parseMessage(account, folder, uid);
  if (!message) return null;
  const { folders, parsed, seen } = message;
  return {
    folders,
    seen,
    subject: parsed.subject || "(no subject)",
    from: addresses(parsed.from),
    fromAddress: parsed.from?.value[0]?.address?.toLowerCase(),
    replyTo: addresses(parsed.replyTo),
    to: addresses(parsed.to),
    cc: addresses(parsed.cc),
    date: parsed.date?.toISOString(),
    html: parsed.html || null,
    text: parsed.text ?? "",
    messageId: parsed.messageId,
    references: [parsed.references ?? []].flat(),
    attachments: parsed.attachments
      .map(({ filename, size, related, contentType }, index) => ({
        index,
        name: filename || `attachment-${index + 1}`,
        size,
        inline: related && contentType.startsWith("image/"),
      }))
      .filter(({ inline }) => !inline),
  };
}

/** mailparser only converts HTML to text when the message has a single part, so give it one. */
export async function htmlToText(html: string) {
  const withoutImages = html.replace(/<img\b[^>]*>/gi, "");
  const { text } = await simpleParser(`Content-Type: text/html; charset=utf-8\r\n\r\n${withoutImages}`);
  return text ?? "";
}

export async function getAttachment(account: Account, folder: string, uid: number, index: number) {
  const message = await parseMessage(account, folder, uid);
  return message?.parsed.attachments[index];
}

export async function getAttachments(account: Account, folder: string, uid: number, indexes: number[]) {
  const message = await parseMessage(account, folder, uid);
  return message?.parsed.attachments.filter((_, index) => indexes.includes(index)) ?? [];
}

/** Opens the folder and tells whether the message is still there: servers report success for missing ones too. */
export async function openWithMessage(client: ImapFlow, folder: string, uid: number) {
  await client.mailboxOpen(folder);
  return Boolean(await client.fetchOne(String(uid), { uid: true }, { uid: true }));
}

/** Returns false if the message is gone or the server refused. */
export function setMessageRead(account: Account, folder: string, uid: number, read: boolean) {
  return withImap(account, async (client) => {
    if (!(await openWithMessage(client, folder, uid))) return false;
    if (read) return client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
    return client.messageFlagsRemove(String(uid), ["\\Seen"], { uid: true });
  });
}

/** Returns false if the folder is unknown, the message is gone or the server refused. */
export function moveTo(account: Account, folder: string, uid: number, target: string) {
  return withImap(account, async (client) => {
    if (!(await listFolders(client)).some(({ path }) => path === target)) return false;
    if (!(await openWithMessage(client, folder, uid))) return false;
    return Boolean(await client.messageMove(String(uid), target, { uid: true }));
  });
}

/** Only works in Trash, so a wrong request can never destroy mail elsewhere. */
export function deleteFromTrash(account: Account, folder: string, uid: number) {
  return withImap(account, async (client) => {
    const trash = (await listFolders(client)).find(({ specialUse }) => specialUse === "\\Trash");
    if (!trash || trash.path !== folder) return false;
    if (!(await openWithMessage(client, folder, uid))) return false;
    return Boolean(await client.messageDelete(String(uid), { uid: true }));
  });
}

export function saveToSent(account: Account, message: Buffer) {
  return withImap(account, async (client) => {
    const sent = (await listFolders(client)).find(({ specialUse }) => specialUse === "\\Sent");
    if (!sent) throw new Error("No Sent folder found");
    await client.append(sent.path, message, ["\\Seen"]);
  });
}
