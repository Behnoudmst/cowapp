type Original = {
  subject: string;
  from: string;
  fromAddress?: string;
  replyTo: string;
  to: string;
  date?: string;
  text: string;
  messageId?: string;
  references: string[];
};

export function buildReply(original: Original, ownEmail: string) {
  const isOwn = original.fromAddress === ownEmail;
  const quoted = original.text.trimEnd().replace(/^/gm, "> ");
  return {
    to: isOwn ? original.to : original.replyTo || original.from,
    subject: /^re:/i.test(original.subject) ? original.subject : `Re: ${original.subject}`,
    text: `\n\n${original.from} wrote:\n${quoted}`,
    inReplyTo: original.messageId ?? "",
    references: [...original.references, original.messageId].filter(Boolean).join(" "),
  };
}
