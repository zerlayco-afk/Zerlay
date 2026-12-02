"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Badge } from "@/components/ui/Badge";
import { faq } from "@/lib/faq";

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();

  return (
    <section id="faq" aria-labelledby="faq-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered." lead="Straight answers. Where something isn’t ready yet, we say so." />
        <div data-reveal className="mx-auto mt-12 max-w-3xl divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white/[0.015]">
          {faq.map((item, i) => {
            const isOpen = open === i;
            const btnId = `${base}-q${i}`;
            const panelId = `${base}-a${i}`;
            return (
              <div key={item.q}>
                <h3>
                  <button id={btnId} type="button" aria-expanded={isOpen} aria-controls={panelId}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-white/[0.02] sm:px-6">
                    <span className="flex-1 text-[16px] font-medium text-fg">{item.q}</span>
                    {item.status ? <Badge tone="orange" className="hidden sm:inline-flex">{item.status}</Badge> : null}
                    <Plus className={`size-5 shrink-0 text-muted transition-transform duration-300 ${isOpen ? "rotate-45 text-fg" : ""}`} aria-hidden="true" />
                  </button>
                </h3>
                <div id={panelId} role="region" aria-labelledby={btnId}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <div className="overflow-hidden">
                    <div className="px-5 pb-5 sm:px-6">
                      {item.status ? <Badge tone="orange" className="mb-3 sm:hidden">{item.status}</Badge> : null}
                      <p className="max-w-2xl text-[15px] leading-relaxed text-muted">{item.a}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
