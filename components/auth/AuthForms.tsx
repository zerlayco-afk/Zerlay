"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button, Field, Input, Alert } from "@/components/app/ui";
import { login, signup, requestPasswordReset, resetPassword } from "@/lib/actions/auth";

function PasswordInput({ id, autoComplete, name = "password" }: { id: string; autoComplete: string; name?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required className="pr-10" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-fg">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const r = await login({ email: String(f.get("email")), password: String(f.get("password")) });
      if (r && !r.ok) setError(r.error);
    });
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password"><PasswordInput id="password" autoComplete="current-password" /></Field>
      <div className="flex justify-end"><Link href="/forgot-password" className="text-[13px] text-violet-3 hover:underline">Forgot password?</Link></div>
      <Button type="submit" size="lg" loading={pending} className="w-full">Sign in</Button>
    </form>
  );
}

export function SignupForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [tz, setTz] = useState("UTC");
  const router = useRouter();
  useEffect(() => { try { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"); } catch {} }, []);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const r = await signup({
        displayName: String(f.get("displayName")), username: String(f.get("username")), email: String(f.get("email")),
        password: String(f.get("password")), timezone: tz,
      });
      if (!r.ok) { setError(r.error); return; }
      router.push(r.data.devLink ? `/onboarding?devVerify=${encodeURIComponent(r.data.devLink)}` : "/onboarding");
      router.refresh();
    });
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="displayName" hint="Shown on your profile"><Input id="displayName" name="displayName" autoComplete="name" maxLength={40} required /></Field>
        <Field label="Username" htmlFor="username" hint="Letters, numbers, _"><Input id="username" name="username" autoComplete="username" maxLength={24} required /></Field>
      </div>
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password" hint="At least 8 characters."><PasswordInput id="password" autoComplete="new-password" /></Field>
      <p className="text-[12.5px] text-subtle">By creating an account you agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>
      <Button type="submit" size="lg" loading={pending} className="w-full">Create free account</Button>
    </form>
  );
}

export function ForgotForm() {
  const [state, setState] = useState<{ done: boolean; devLink?: string | null; error?: string }>({ done: false });
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    start(async () => {
      const r = await requestPasswordReset({ email });
      setState(r.ok ? { done: true, devLink: r.data.devLink } : { done: false, error: r.error });
    });
  }
  if (state.done) {
    return (
      <div className="space-y-3">
        <Alert tone="success">If an account exists for that email, we’ve sent a link to reset your password. It expires in 1 hour.</Alert>
        {state.devLink ? <Alert tone="warning">Development mode (no email provider configured): <a className="break-all underline" href={state.devLink}>open the reset link</a></Alert> : null}
      </div>
    );
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">Send reset link</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) { setError("The passwords don’t match."); return; }
    start(async () => {
      const r = await resetPassword({ token, password: String(f.get("password")) });
      if (r && !r.ok) setError(r.error);
    });
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="New password" htmlFor="password" hint="At least 8 characters."><PasswordInput id="password" autoComplete="new-password" /></Field>
      <Field label="Confirm new password" htmlFor="confirm"><PasswordInput id="confirm" name="confirm" autoComplete="new-password" /></Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">Save new password</Button>
    </form>
  );
}
