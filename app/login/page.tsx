import { MailIcon } from "lucide-react";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="m-auto w-full max-w-sm p-6">
      <span aria-hidden className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
        <MailIcon className="size-7" />
      </span>
      <h1 className="text-2xl font-semibold">Sign in to cowApp</h1>
      <p className="mt-1 mb-8 text-muted-foreground">Use your mailbox address and password.</p>
      <LoginForm />
    </main>
  );
}
