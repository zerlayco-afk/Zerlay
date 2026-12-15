import { site } from "@/lib/site";

export const PRIVACY_UPDATED = "8 December 2026";

export function PrivacyContent() {
  return (
    <>
      <p>
        This policy explains what information ZERLAY collects when you use the website and the app, and how we use it.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, username, email address and a securely hashed password.</li>
        <li><strong>Your productivity data:</strong> tasks, projects, focus sessions, XP, achievements, challenges and settings you create in the app.</li>
        <li><strong>Social features:</strong> friends, competitions and what you choose to show on your public profile. You can make your profile private in Settings.</li>
        <li><strong>Billing:</strong> if you subscribe, you pay on the secure page of our payment provider (a bank card page from Epoint or PASHA Bank, or Stripe). We receive the payment status and a masked card number, never your full card number or CVV.</li>
        <li><strong>AI coach:</strong> when you message the coach, your message and a summary of your tasks are sent to our AI provider (Anthropic or Google Gemini, whichever is turned on) to generate a reply. We never send your password or payment details.</li>
        <li><strong>Demo accounts:</strong> if you try the demo, a temporary account with sample data is created and permanently deleted after 24 hours.</li>
        <li><strong>Waitlist details:</strong> your email address and, if you choose to give it, your first name.</li>
        <li><strong>Messages you send us:</strong> if you email us, we receive your email address and the content of your message.</li>
      </ul>
      <p>We use a single essential cookie to keep you signed in. We don’t use advertising cookies or third-party tracking. The demos on the home page run entirely in your browser.</p>
      <h2>How we use it</h2>
      <ul>
        <li>To provide the app: your plans, reminders, rewards, analytics and coaching.</li>
        <li>To send account emails (verification, password reset) and important product updates.</li>
        <li>To reply to your questions.</li>
      </ul>
      <p>We do not sell your information or share it with advertisers.</p>
      <h2>Classes and parent links</h2>
      <ul>
        <li><strong>Classes:</strong> a teacher sees only your progress on work they assigned (task status, cards studied, test scores, homework you submit). Teachers never see your personal tasks, notes or tutor chats. The class league shows your name and points only if you turn it on.</li>
        <li><strong>Parent links (optional):</strong> nothing is shared unless you create a code, your parent or guardian enters it, and you approve. They then see study days, class work completion, upcoming deadlines and weekly numbers, never tutor chats, notes, personal task names, AI history or test answers. You can remove access at any time in Settings.</li>
      </ul>
      <p>If you are under 18, some schools and countries require a parent, guardian or school to agree before students use online study tools. Please check this with them.</p>
      <h2>Where it is stored</h2>
      <p>Data is stored with our database provider (Supabase). Payments go through our payment provider (Epoint, PASHA Bank or Stripe). We use Anthropic or Google Gemini for the AI coach and Resend for email. Access is limited to the ZERLAY team.</p>
      <h2>How long we keep it</h2>
      <p>We keep your account data while your account exists. You can delete your account at any time in Settings, which permanently removes your data from the app.</p>
      <h2>Your choices</h2>
      <p>
        You can unsubscribe from our emails at any time, and you can ask us to access, correct or delete your information by emailing{" "}
        <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>
      <h2>Contact</h2>
      <p>Questions about this policy: <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
    </>
  );
}
