"use client";

import { startTransition, useActionState } from "react";
import { signIn } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ email }: { email: string }) {
  const [error, submit, pending] = useActionState(signIn, null);

  return (
    <form
      className="space-y-5"
      // Not the action prop: React would clear the fields after a failed attempt.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => submit(formData));
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="email">Email address</Label>
        <Input id="email" name="email" type="email" autoComplete="username" defaultValue={email} required className="h-12 px-3 md:text-base" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-describedby="password-hint"
          className="h-12 px-3 md:text-base"
        />
        <p id="password-hint" className="text-sm text-muted-foreground">
          If you use two-factor sign-in, create an app password for IMAP and SMTP in mailcow and use it here.
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-12 w-full text-base">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
