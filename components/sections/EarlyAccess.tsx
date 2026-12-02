"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, AlertCircle, Loader2, Mail, Info, Copy, Check } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { LogoMark } from "@/components/ui/Logo";
import { LegalLink } from "@/components/legal/LegalLink";
import { site } from "@/lib/site";
import { joinWaitlist, validateEmail, type WaitlistResult } from "@/lib/waitlist-client";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "done"; result: WaitlistResult; email: string; name: string };

export function EarlyAccess() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [emailError, setEmailError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") || "").trim();
    const firstName = String(data.get("firstName") || "").trim();
    const company = String(data.get("company") || "");

    const err = validateEmail(email);
    if (err) {
      setEmailError(err);
      emailRef.current?.focus();
      return;
    }
    setEmailError(null);
    setState({ kind: "loading" });
    const result = await joinWaitlist({ email, firstName, company });
    if (result.status === "error") {
      setState({ kind: "idle" });
      setEmailError(result.message);
      return;
    }
    setState({ kind: "done", result, email, name: firstName });
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(site.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.getElementById("wl-contact-email");
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  }

  const reset = () => { setState({ kind: "idle" }); setTimeout(() => emailRef.current?.focus(), 0); };

  return (
    <section id="early-access" aria-labelledby="early-title" className="relative py-24 sm:py-32">
      <Container>
        <div data-reveal className="relative overflow-hidden rounded-[28px] border border-line-strong bg-ink-900 px-5 py-14 sm:px-12 sm:py-20">
          <div aria-hidden="true" className="grid-bg pointer-events-none absolute inset-0 opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[900px] max-w-[200%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,0.32),transparent)]" />

          <div className="relative mx-auto max-w-xl text-center">
            <div className="mx-auto mb-7 w-fit animate-float [perspective:600px]">
              <div className="[transform:rotateX(12deg)_rotateY(-18deg)] drop-shadow-[0_20px_40px_rgba(139,92,246,0.45)]">
                <LogoMark size={64} />
              </div>
            </div>
            <h2 id="early-title" className="text-3xl font-semibold leading-tight sm:text-[2.75rem]">Be among the first to experience ZERLAY.</h2>
            <p className="mt-4 text-base text-muted sm:text-lg">
              We’re building a smarter way to get things done. Join the early-access list and follow our journey.
            </p>

            <div aria-live="polite">
              {state.kind === "done" ? (
                <Confirmation state={state} onReset={reset} onCopy={copyEmail} copied={copied} />
              ) : (
                <form onSubmit={onSubmit} noValidate className="mx-auto mt-10 max-w-md text-left" aria-describedby="early-note" aria-busy={state.kind === "loading"}>
                  <div className="grid gap-3">
                    <div>
                      <label htmlFor="wl-first" className="mb-1.5 block text-[13px] text-fg-2">First name <span className="text-subtle">(optional)</span></label>
                      <input id="wl-first" name="firstName" type="text" autoComplete="given-name" maxLength={80}
                        className="h-12 w-full rounded-xl border border-line-strong bg-ink-850 px-4 text-[15px] text-fg placeholder:text-subtle focus:border-violet/60 focus:outline-none focus:ring-4 focus:ring-violet/15"
                        placeholder="Alex" />
                    </div>
                    <div>
                      <label htmlFor="wl-email" className="mb-1.5 block text-[13px] text-fg-2">Email address</label>
                      <input ref={emailRef} id="wl-email" name="email" type="email" required autoComplete="email" inputMode="email" maxLength={254}
                        aria-invalid={emailError ? true : undefined} aria-describedby={emailError ? "wl-email-error" : undefined}
                        onChange={() => emailError && setEmailError(null)}
                        className={`h-12 w-full rounded-xl border bg-ink-850 px-4 text-[15px] text-fg placeholder:text-subtle focus:outline-none focus:ring-4 ${emailError ? "border-z-pink/60 focus:ring-z-pink/15" : "border-line-strong focus:border-violet/60 focus:ring-violet/15"}`}
                        placeholder="you@example.com" />
                      {emailError ? (
                        <p id="wl-email-error" role="alert" className="mt-1.5 flex items-center gap-1.5 text-[13px] text-z-pink"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />{emailError}</p>
                      ) : null}
                    </div>
                    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                      <label htmlFor="wl-company">Company</label>
                      <input id="wl-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
                    </div>
                    <button type="submit" disabled={state.kind === "loading"}
                      className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#9b74ff] to-violet-deep text-[15px] font-medium text-white shadow-[0_10px_30px_-10px_rgba(139,92,246,0.8),inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70">
                      {state.kind === "loading" ? <><Loader2 className="size-4 animate-spin" aria-hidden="true" />Joining…</> : <>Join the waitlist <ArrowRight className="size-4" aria-hidden="true" /></>}
                    </button>
                  </div>
                  <p id="early-note" className="mt-4 text-center text-[12.5px] text-subtle">
                    We’ll only email you about ZERLAY. Unsubscribe any time. See our{" "}
                    <LegalLink doc="privacy" className="underline underline-offset-4 hover:text-fg-2">Privacy Policy</LegalLink>.
                  </p>
                </form>
              )}
            </div>

            <p className="mt-8 inline-flex flex-wrap items-center justify-center gap-2 text-[13px] text-muted">
              <Mail className="size-4" aria-hidden="true" /> Questions? <a href={`mailto:${site.email}`} className="text-fg-2 underline underline-offset-4 hover:text-fg">{site.email}</a>
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Confirmation({ state, onReset, onCopy, copied }: { state: Extract<State, { kind: "done" }>; onReset: () => void; onCopy: () => void; copied: boolean }) {
  const { result, email, name } = state;
  const hi = name ? `, ${name}` : "";

  if (result.status === "saved" || result.status === "already") {
    return (
      <div className="mx-auto mt-10 max-w-md animate-bubble rounded-2xl border border-z-green/30 bg-z-green/[0.07] p-6 text-left">
        <p className="flex items-center gap-2 font-semibold text-z-green"><CheckCircle2 className="size-5" aria-hidden="true" />
          {result.status === "already" ? `You’re already on the list${hi}` : `You’re on the list${hi}!`}
        </p>
        <p className="mt-2 text-[15px] text-fg-2">
          {result.status === "already"
            ? <><span className="text-fg">{email}</span> is already registered. We’ll email you when early access opens.</>
            : <>We’ve saved <span className="text-fg">{email}</span>. We’ll email you when early access opens.</>}
        </p>
        <button type="button" onClick={onReset} className="mt-4 text-sm text-muted underline underline-offset-4 hover:text-fg">Register another email</button>
      </div>
    );
  }

  // No backend connected: a clear, calm confirmation that is honest about what happened.
  const preview = result.status === "offline" && result.reason === "preview";
  return (
    <div className="mx-auto mt-10 max-w-md animate-bubble rounded-2xl border border-violet/30 bg-violet/[0.08] p-6 text-left">
      <p className="flex items-center gap-2 font-semibold text-violet-3"><Info className="size-5" aria-hidden="true" />
        {preview ? `Thanks${hi}! This is a preview` : `Thanks${hi}! Sign-ups open soon`}
      </p>
      <p className="mt-2 text-[15px] text-fg-2">
        {preview
          ? <>This preview isn’t connected to the waitlist, so <span className="text-fg">{email}</span> wasn’t stored. On zerlay.co, this form saves you to the early-access list.</>
          : <>Online sign-ups aren’t switched on yet, so <span className="text-fg">{email}</span> wasn’t stored.</>}
      </p>
      <p className="mt-3 text-[14px] text-muted">To join right now, email us and we’ll add you:</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span id="wl-contact-email" className="select-all rounded-lg border border-line-strong bg-ink-850 px-3 py-1.5 font-mono text-[13px] text-fg">{site.email}</span>
        <button type="button" onClick={onCopy} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] text-fg-2 hover:border-violet/50">
          {copied ? <><Check className="size-3.5" aria-hidden="true" />Copied</> : <><Copy className="size-3.5" aria-hidden="true" />Copy</>}
        </button>
        <a href={`mailto:${site.email}?subject=ZERLAY%20early%20access&body=Please%20add%20${encodeURIComponent(email)}%20to%20the%20early-access%20list.`}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-medium text-ink-950">
          <Mail className="size-3.5" aria-hidden="true" />Email us
        </a>
      </div>
      <button type="button" onClick={onReset} className="mt-4 text-sm text-muted underline underline-offset-4 hover:text-fg">Back to the form</button>
    </div>
  );
}
