import { site } from "@/lib/site";

export const TERMS_UPDATED = "5 December 2026";

export function TermsContent() {
  return (
    <>
      <p>
        These terms apply to your use of the ZERLAY website and app. They are interim terms. Full terms, including the terms for
        paid plans, will be published before paid plans are switched on.
      </p>
      <h2>The website</h2>
      <p>
        Previews on the home page use sample data and run in your browser. The demo account is a real, temporary account filled with
        sample data; it is deleted after 24 hours. Features may change as ZERLAY develops.
      </p>
      <h2>Waitlist</h2>
      <p>
        Joining the waitlist does not guarantee particular features, dates or pricing. We will only email waitlist members about ZERLAY.
      </p>
      <h2>Not medical advice</h2>
      <p>ZERLAY is a productivity tool. It is not a medical product and does not diagnose, treat or replace care for ADHD or any other condition.</p>
      <h2>Intellectual property</h2>
      <p>The ZERLAY name, logo and website content belong to ZERLAY. Please don’t reuse them without permission.</p>
      <h2>Changes</h2>
      <p>We may update these terms as ZERLAY develops. The date above shows when they last changed.</p>
      <h2>Contact</h2>
      <p>Questions about these terms: <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
    </>
  );
}
