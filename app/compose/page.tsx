import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ComposeForm } from "@/components/compose-form";
import { LoadingPage } from "@/components/loading";
import { getMessage, htmlToText } from "@/lib/imap";
import { numberParam, type SearchParams, textParam } from "@/lib/params";
import { buildReply } from "@/lib/reply";
import { requireSession, withAccount } from "@/lib/session";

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
  if (!uid) {
    await requireSession();
    return <ComposeForm key="new" />;
  }

  const folder = textParam(params.folder) || "INBOX";
  const reply = await withAccount(async (account) => {
    const original = await getMessage(account, folder, uid);
    if (!original) return null;
    const text = original.text || (await htmlToText(original.html ?? ""));
    return buildReply({ ...original, text }, account.email);
  });
  if (!reply) notFound();
  return <ComposeForm key={`${folder}:${uid}`} reply={reply} />;
}
