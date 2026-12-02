import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/LegalPage";
import { TermsContent, TERMS_UPDATED } from "@/components/legal/TermsContent";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for using the ZERLAY website and joining the early-access waitlist.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated={TERMS_UPDATED}>
      <TermsContent />
    </LegalPage>
  );
}
