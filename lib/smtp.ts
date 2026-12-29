import nodemailer from "nodemailer";
import addressparser from "nodemailer/lib/addressparser";
import type Mail from "nodemailer/lib/mailer";
import { decrypt } from "./crypto.ts";
import type { Account } from "./db.ts";
import { mailHost, saveToSent } from "./imap.ts";

/** nodemailer silently skips entries without a usable address, so they are reported before sending. */
export function invalidRecipients(field: string) {
  return addressparser(field, { flatten: true })
    .filter(({ address }) => !address)
    .map(({ name }) => name);
}

export function senderOf({ name, email }: Pick<Account, "name" | "email">) {
  return name ? { name, address: email } : email;
}

/** Sends the message and returns a warning if it was sent but something else went wrong. */
export async function sendMail(account: Account, mail: Mail.Options) {
  // Built once so the copy in Sent is identical to what was delivered.
  const { message, envelope } = await nodemailer
    .createTransport({ streamTransport: true, buffer: true, newline: "windows" })
    .sendMail({ ...mail, from: senderOf(account), disableFileAccess: true, disableUrlAccess: true });

  const { rejected } = await nodemailer
    .createTransport({
      host: mailHost(),
      port: 465,
      secure: true,
      auth: { user: account.email, pass: decrypt(account.password_enc) },
    })
    .sendMail({ envelope: { from: account.email, to: envelope.to }, raw: message as Buffer });

  const warnings: string[] = [];
  if (rejected.length > 0) {
    warnings.push(`The server refused these recipients: ${rejected.join(", ")}.`);
  }
  try {
    await saveToSent(account, message as Buffer);
  } catch (error) {
    console.error("Saving to Sent failed:", error);
    warnings.push("Your message was sent, but it could not be saved to the Sent folder.");
  }
  return warnings.join(" ");
}
