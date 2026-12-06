"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Badge } from "@/components/ui/Badge";
import { useTranslations } from "next-intl";
import { FAQ_KEYS, FAQ_IN_DEVELOPMENT } from "@/lib/faq";
import { site } from "@/lib/site";

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();
  const t = useTranslations("land.faq");
  const faq = FAQ_KEYS.map((k) => ({ q: t(`${k}.q`), a: t(`${k}.a`, { email: site.email }), status: FAQ_IN_DEVELOPMENT.has(k) ? t("status") : null }));

  return (
    <section id="faq" aria-labelledby="faq-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading id="faq-title" eyebrow={t("eyebrow")} title={t("title")} lead={t("lead")} />
        <div data-reveal className="mx-auto mt-12 max-w-3xl divide-y divide-line overflow-hidden rounded-2xl border border-line bg-fg/[0.015]">
          {faq.map((item, i) => {
            const isOpen = open === i;
            const btnId = `${base}-q${i}`;
            const panelId = `${base}-a${i}`;
            return (
              <div key={item.q}>
                <h3>
                  <button id={btnId} type="button" aria-expanded={isOpen} aria-controls={panelId}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-fg/[0.02] sm:px-6">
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
