import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { saveNames } from "@/app/actions";
import { LoadingPage } from "@/components/loading";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingPage label="Loading…" />}>
      <Names />
    </Suspense>
  );
}

async function Names() {
  const { accounts } = await requireSession();
  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-background px-2 py-2">
        <Link href="/" aria-label="Back" className={cn(buttonVariants({ variant: "ghost" }), "size-11")}>
          <ArrowLeftIcon className="size-5" />
        </Link>
        <h1 className="text-xl font-semibold">Your name</h1>
      </header>
      <main className="flex-1 px-4 pb-8">
        <p className="mb-6 text-sm text-muted-foreground">
          People see this name next to your address. Leave it empty to show only the address.
        </p>
        <form action={saveNames} className="space-y-5">
          {accounts.map(({ email, name }) => (
            <div key={email} className="space-y-2">
              <Label htmlFor={`name:${email}`}>{email}</Label>
              <Input
                id={`name:${email}`}
                name={`name:${email}`}
                defaultValue={name}
                maxLength={100}
                autoComplete="name"
                placeholder="Your name"
                className="h-12 px-3 md:text-base"
              />
            </div>
          ))}
          <Button type="submit" className="h-12 w-full text-base">
            Save
          </Button>
        </form>
      </main>
    </>
  );
}
