import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Container } from "./Container";
import { Logo } from "./Logo";
import { Footer } from "@/components/sections/Footer";
import { legalProse } from "@/components/legal/prose";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line">
        <Container className="flex h-16 items-center justify-between">
          <Logo homePage={false} />
          <a href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="size-4" aria-hidden="true" />Back to home</a>
        </Container>
      </header>
      <main id="main" className="py-16 sm:py-24">
        <Container className="max-w-3xl">
          <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>
          <p className="mt-3 text-sm text-subtle">Last updated: {updated}</p>
          <div className={`mt-10 max-w-[70ch] ${legalProse}`}>{children}</div>
        </Container>
      </main>
      <Footer homePage={false} />
    </>
  );
}
