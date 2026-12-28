import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ComposeForm } from "@/components/compose-form";
import { LoadingPage } from "@/components/loading";
import { getMessage, htmlToText } from "@/lib/imap";
import { mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { buildReply } from "@/lib/reply";
import { requireSession, signInUrl, withAccount } from "@/lib/session";

export default function ComposePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingPage label="Loading…" />}>
      <Compose searchParams={searchParams} />
    </Suspense>
  );
}

async function Compose({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const uid = numberParam(params.uid);
  const email = textParam(params.account);
  const { accounts } = await requireSession();
  const usable = accounts.filter((account) => !account.needs_login).map((account) => account.email);
  if (!uid) {
    const from = email ? await withAccount(email, async (account) => account.email) : usable[0];
    if (!from) redirect(signInUrl(accounts[0].email));
    return <ComposeForm key={`new:${email}`} accounts={usable} from={from} back={mailUrl("/", { account: email })} />;
  }

  const folder = textParam(params.folder) || "INBOX";
  const { from, reply } = await withAccount(email, async (account) => {
    const original = await getMessage(account, folder, uid);
    if (!original) return { from: account.email, reply: null };
    const text = original.text || (await htmlToText(original.html ?? ""));
    return { from: account.email, reply: buildReply({ ...original, text }, account.email) };
  });
  if (!reply) notFound();
  return (
    <ComposeForm
      key={`${from}:${folder}:${uid}`}
      accounts={usable}
      from={from}
      back={mailUrl("/", { account: from, folder })}
      reply={reply}
    />
  );
}
