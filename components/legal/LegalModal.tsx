"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { LegalDoc } from "./LegalLink";
import { PrivacyContent, PRIVACY_UPDATED } from "./PrivacyContent";
import { TermsContent, TERMS_UPDATED } from "./TermsContent";
import { legalProse } from "./prose";

const docs = {
  privacy: { title: "Privacy Policy", updated: PRIVACY_UPDATED, Body: PrivacyContent },
  terms: { title: "Terms of Service", updated: TERMS_UPDATED, Body: TermsContent },
} as const;

/** In-page dialog for the Privacy Policy and Terms of Service. */
export function LegalModal() {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<LegalDoc>("privacy");

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const open = (d: LegalDoc) => {
      setDoc(d);
      if (!dlg.open) dlg.showModal();
      document.documentElement.style.overflow = "hidden";
      requestAnimationFrame(() => bodyRef.current?.scrollTo({ top: 0 }));
    };
    const onLegal = (e: Event) => {
      e.preventDefault(); // tells LegalLink the modal handled it
      open((e as CustomEvent<LegalDoc>).detail);
    };
    const onHash = () => {
      const h = window.location.hash.slice(1);
      if (h === "privacy" || h === "terms") open(h);
    };
    const onClose = () => {
      document.documentElement.style.overflow = "";
    };
    window.addEventListener("zerlay:legal", onLegal);
    window.addEventListener("hashchange", onHash);
    dlg.addEventListener("close", onClose);
    onHash();
    return () => {
      window.removeEventListener("zerlay:legal", onLegal);
      window.removeEventListener("hashchange", onHash);
      dlg.removeEventListener("close", onClose);
    };
  }, []);

  const { title, updated, Body } = docs[doc];

  return (
    <dialog
      ref={ref}
      aria-labelledby="legal-title"
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className="m-auto w-[min(720px,calc(100vw-24px))] max-h-[min(86dvh,860px)] overflow-hidden rounded-[22px] border border-line-strong bg-ink-900 p-0 text-fg shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] backdrop:bg-ink-950/75 backdrop:backdrop-blur-sm open:animate-bubble"
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-7">
          <div className="flex gap-1 rounded-full border border-line bg-white/[0.03] p-1 text-[13px]" role="tablist" aria-label="Legal documents">
            {(Object.keys(docs) as LegalDoc[]).map((d) => (
              <button key={d} type="button" role="tab" aria-selected={doc === d} onClick={() => { setDoc(d); bodyRef.current?.scrollTo({ top: 0 }); }}
                className={`rounded-full px-3 py-1 transition ${doc === d ? "bg-white/[0.09] text-fg" : "text-muted hover:text-fg"}`}>
                {docs[d].title}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close"
            className="ml-auto grid size-9 place-items-center rounded-full border border-line-strong text-muted transition hover:text-fg">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div ref={bodyRef} className="overflow-y-auto overscroll-contain px-5 py-6 sm:px-7 sm:py-8">
          <h2 id="legal-title" className="text-2xl font-semibold sm:text-3xl">{title}</h2>
          <p className="mt-1.5 text-sm text-subtle">Last updated: {updated}</p>
          <div className={`mt-6 ${legalProse}`}>
            <Body />
          </div>
        </div>
      </div>
    </dialog>
  );
}
