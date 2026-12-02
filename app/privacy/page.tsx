import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/LegalPage";
import { PrivacyContent, PRIVACY_UPDATED } from "@/components/legal/PrivacyContent";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ZERLAY collects and uses information from its website and early-access waitlist.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated={PRIVACY_UPDATED}>
      <PrivacyContent />
    </LegalPage>
  );
}
