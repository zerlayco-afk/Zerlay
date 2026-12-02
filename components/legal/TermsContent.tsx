import { site } from "@/lib/site";

export const TERMS_UPDATED = "1 December 2026";

export function TermsContent() {
  return (
    <>
      <p>
        These terms apply to your use of the ZERLAY website and early-access waitlist. ZERLAY is in development. Full terms for the
        product will be published before launch.
      </p>
      <h2>The website</h2>
      <p>
        Product previews, demonstrations and sample data on this website are illustrative. They show the direction of the product and
        may change before launch. The assistant demo uses a simple planner that runs in your browser. It is not connected to a live AI system.
      </p>
      <h2>Early access</h2>
      <p>
        Joining the waitlist does not guarantee access, a launch date or particular features or pricing. We will contact waitlist members
        when early access becomes available.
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
