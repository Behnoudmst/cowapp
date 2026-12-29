import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ComposeForm } from "@/components/compose-form";
import { LoadingPage } from "@/components/loading";
import { getMessage, htmlToText } from "@/lib/imap";
import { mailUrl, numberParam, type SearchParams, textParam } from "@/lib/params";
import { buildForward, buildReply } from "@/lib/reply";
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
  const mode = textParam(params.mode);
  const { accounts } = await requireSession();
  const usable = accounts.filter((account) => !account.needs_login).map((account) => account.email);
  if (!uid) {
    const from = email ? await withAccount(email, async (account) => account.email) : usable[0];
    if (!from) redirect(signInUrl(accounts[0].email));
    return <ComposeForm key={`new:${email}`} accounts={usable} from={from} back={mailUrl("/", { account: email })} />;
  }

  const folder = textParam(params.folder) || "INBOX";
  const { from, reply, attachments } = await withAccount(email, async (account) => {
    const original = await getMessage(account, folder, uid);
    if (!original) return { from: account.email, reply: null, attachments: [] };
    const text = original.text || (await htmlToText(original.html ?? ""));
    if (mode === "forward") {
      return { from: account.email, reply: buildForward({ ...original, text }), attachments: original.attachments };
    }
    return {
      from: account.email,
      reply: buildReply({ ...original, text }, account.email, mode === "all"),
      attachments: [],
    };
  });
  if (!reply) notFound();
  return (
    <ComposeForm
      key={`${mode}:${from}:${folder}:${uid}`}
      accounts={usable}
      from={from}
      back={mailUrl("/", { account: from, folder })}
      title={mode === "forward" ? "Forward" : mode === "all" ? "Reply all" : "Reply"}
      reply={reply}
      forward={{ account: from, folder, uid, attachments }}
    />
  );
}
