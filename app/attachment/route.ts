import type { NextRequest } from "next/server";
import { getAttachment } from "@/lib/imap";
import { numberParam, textParam } from "@/lib/params";
import { withAccount } from "@/lib/session";

export async function GET(request: NextRequest) {
  const { account: email, folder, uid, index } = Object.fromEntries(request.nextUrl.searchParams);
  const attachment = await withAccount(textParam(email), (account) =>
    getAttachment(account, textParam(folder), numberParam(uid), numberParam(index)),
  );
  if (!attachment) return new Response("Attachment not found", { status: 404 });

  const type = /^[\w.+-]+\/[\w.+-]+$/.test(attachment.contentType)
    ? attachment.contentType
    : "application/octet-stream";
  const name = encodeURIComponent((attachment.filename || "attachment").toWellFormed());
  return new Response(new Uint8Array(attachment.content), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename*=UTF-8''${name.replaceAll("'", "%27")}`,
      "Cache-Control": "private, no-store",
    },
  });
}
