"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Field, Input, Alert } from "@/components/app/ui";
import { login, signup, requestPasswordReset, resetPassword } from "@/lib/actions/auth";

function PasswordInput({ id, autoComplete, name = "password" }: { id: string; autoComplete: string; name?: string }) {
  const [show, setShow] = useState(false);
  const t = useTranslations("auth");
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required className="pr-10" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("hide") : t("show")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-fg">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm() {
  const t = useTranslations("auth");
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
      <Field label={t("email")} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label={t("password")} htmlFor="password"><PasswordInput id="password" autoComplete="current-password" /></Field>
      <div className="flex justify-end"><Link href="/forgot-password" className="text-[13px] text-violet-3 hover:underline">{t("forgot")}</Link></div>
      <Button type="submit" size="lg" loading={pending} className="w-full">{t("signIn")}</Button>
    </form>
  );
}

/** "I am a…" choice at signup. It sets the dashboard and menu and can be changed later in Settings. */
function AccountTypePicker() {
  const t = useTranslations("auth.type");
  return (
    <fieldset>
      <legend className="mb-2 text-[13.5px] font-medium text-fg">{t("label")}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {(["student", "teacher", "personal"] as const).map((k) => (
          <label key={k} className="flex cursor-pointer flex-col rounded-xl border border-line p-3 transition-colors has-[:checked]:border-violet has-[:checked]:bg-violet/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet">
            <span className="flex items-center gap-2 text-[14px] font-medium text-fg">
              <input type="radio" name="accountType" value={k} defaultChecked={k === "personal"} className="accent-[var(--color-violet)]" />{t(k)}
            </span>
            <span className="mt-1 text-[12px] leading-snug text-muted">{t(`${k}D`)}</span>
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-[12px] text-subtle">{t("hint")}</p>
    </fieldset>
  );
}

export function SignupForm() {
  const t = useTranslations("auth");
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
        password: String(f.get("password")), timezone: tz, accountType: (f.get("accountType") || "personal") as "student" | "teacher" | "personal",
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
        <Field label={t("name")} htmlFor="displayName" hint={t("nameHint")}><Input id="displayName" name="displayName" autoComplete="name" maxLength={40} required /></Field>
        <Field label={t("username")} htmlFor="username" hint={t("userHint")}><Input id="username" name="username" autoComplete="username" maxLength={24} required /></Field>
      </div>
      <Field label={t("email")} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label={t("password")} htmlFor="password" hint={t("pwHint")}><PasswordInput id="password" autoComplete="new-password" /></Field>
      <AccountTypePicker />
      <p className="text-[12.5px] text-subtle">{t.rich("agree", { terms: (c) => <Link href="/terms" className="underline">{c}</Link>, privacy: (c) => <Link href="/privacy" className="underline">{c}</Link> })}</p>
      <Button type="submit" size="lg" loading={pending} className="w-full">{t("create")}</Button>
    </form>
  );
}

export function ForgotForm() {
  const t = useTranslations("auth");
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
        <Alert tone="success">{t("sentB")}</Alert>
        {state.devLink ? <Alert tone="warning">{t.rich("devB", { a: (c) => <a className="break-all underline" href={state.devLink!}>{c}</a> })}</Alert> : null}
      </div>
    );
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <Field label={t("email")} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">{t("send")}</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) { setError(t("mismatch")); return; }
    start(async () => {
      const r = await resetPassword({ token, password: String(f.get("password")) });
      if (r && !r.ok) setError(r.error);
    });
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label={t("newPw")} htmlFor="password" hint={t("pwHint")}><PasswordInput id="password" autoComplete="new-password" /></Field>
      <Field label={t("confirmPw")} htmlFor="confirm"><PasswordInput id="confirm" name="confirm" autoComplete="new-password" /></Field>
      <Button type="submit" size="lg" loading={pending} className="w-full">{t("savePw")}</Button>
    </form>
  );
}
