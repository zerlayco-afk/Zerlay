import { LogoMark } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <div className="mx-auto w-fit"><LogoMark size={56} /></div>
        <p className="mt-8 font-mono text-sm text-violet-3">404</p>
        <h1 className="mt-2 text-3xl font-semibold">This page doesn’t exist.</h1>
        <p className="mt-3 text-muted">But your next step does.</p>
        <a href="/" className="mt-8 inline-flex h-11 items-center rounded-full bg-white px-5 text-sm font-medium text-ink-950">Back to home</a>
      </div>
    </main>
  );
}
