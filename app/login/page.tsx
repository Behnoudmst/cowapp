import { ArrowLeftIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { removeInbox } from "@/app/actions";
import { LoadingPage } from "@/components/loading";
import { LoginForm } from "@/components/login-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { type SearchParams, textParam } from "@/lib/params";
import { sessionAccounts } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingPage label="Loading…" />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

/** Also adds further inboxes, and renews the password of one that was changed. */
async function Login({ searchParams }: { searchParams: SearchParams }) {
  const email = textParam((await searchParams).email);
  const accounts = await sessionAccounts();
  const isKnown = accounts.some((account) => account.email === email && account.needs_login);
  const title = isKnown ? "Sign in again" : accounts.length > 0 ? "Add an inbox" : "Sign in to cowApp";

  return (
    <>
      {accounts.some((account) => !account.needs_login) && (
        <header className="px-2 py-2">
          <Link href="/" aria-label="Back" className={cn(buttonVariants({ variant: "ghost" }), "size-11")}>
            <ArrowLeftIcon className="size-5" />
          </Link>
        </header>
      )}
      <main className="m-auto w-full max-w-sm p-6">
        <span aria-hidden className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <MailIcon className="size-7" />
        </span>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 mb-8 text-muted-foreground">
          {isKnown ? "The mail server no longer accepts the saved password." : "Use your mailbox address and password."}
        </p>
        <LoginForm key={email} email={email} />
        {isKnown && (
          <form action={removeInbox.bind(null, email)} className="mt-3">
            <Button type="submit" variant="ghost" className="h-12 w-full text-base">
              Remove this inbox
            </Button>
          </form>
        )}
      </main>
    </>
  );
}
