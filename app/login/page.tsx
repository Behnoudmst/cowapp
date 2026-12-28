import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="m-auto w-full max-w-sm p-6">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Use your mailbox address and password.</p>
      <LoginForm />
    </main>
  );
}
