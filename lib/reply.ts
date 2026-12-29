import addressparser from "nodemailer/lib/addressparser";

type Original = {
  subject: string;
  from: string;
  fromAddress?: string;
  replyTo: string;
  to: string;
  cc?: string;
  date?: string;
  text: string;
  messageId?: string;
  references: string[];
};

function parse(field: string) {
  return addressparser(field, { flatten: true }).filter(({ address }) => address);
}

function sender(original: Pick<Original, "from" | "replyTo">) {
  return original.replyTo || original.from;
}

/** Everyone a plain reply would leave out, without yourself and without repeats. */
export function otherRecipients(
  original: Pick<Original, "from" | "fromAddress" | "replyTo" | "to" | "cc">,
  ownEmail: string,
) {
  const isOwn = original.fromAddress === ownEmail;
  const seen = new Set([ownEmail, ...parse(isOwn ? original.to : sender(original)).map(({ address }) => address.toLowerCase())]);
  return parse([isOwn ? "" : original.to, original.cc].filter(Boolean).join(", "))
    .filter(({ address }) => !seen.has(address.toLowerCase()) && seen.add(address.toLowerCase()))
    .map(({ name, address }) => (name ? `"${name.replace(/["\\]/g, "\\$&")}" <${address}>` : address))
    .join(", ");
}

export function buildReply(original: Original, ownEmail: string, all = false) {
  const isOwn = original.fromAddress === ownEmail;
  const quoted = original.text.trimEnd().replace(/^/gm, "> ");
  return {
    to: isOwn ? original.to : sender(original),
    cc: all ? otherRecipients(original, ownEmail) : "",
    subject: /^re:/i.test(original.subject) ? original.subject : `Re: ${original.subject}`,
    text: `\n\n${original.from} wrote:\n${quoted}`,
    inReplyTo: original.messageId ?? "",
    references: [...original.references, original.messageId].filter(Boolean).join(" "),
  };
}

/** Same shape as a reply, so the compose form treats both alike. */
export function buildForward(original: Original): ReturnType<typeof buildReply> {
  const lines = [
    "---------- Forwarded message ----------",
    `From: ${original.from}`,
    // In UTC, because the server does not know the phone's time zone.
    original.date && `Date: ${new Date(original.date).toUTCString()}`,
    `Subject: ${original.subject}`,
    `To: ${original.to}`,
    original.cc && `Cc: ${original.cc}`,
  ];
  return {
    to: "",
    cc: "",
    subject: /^fwd?:/i.test(original.subject) ? original.subject : `Fwd: ${original.subject}`,
    text: `\n\n${lines.filter(Boolean).join("\n")}\n\n${original.text.trimEnd()}`,
    inReplyTo: "",
    references: "",
  };
}
