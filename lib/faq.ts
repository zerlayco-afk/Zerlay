import { site } from "./site";

export type FaqItem = { q: string; a: string; status?: "In development" };

export const faq: FaqItem[] = [
  {
    q: "What is ZERLAY?",
    a: "ZERLAY is an AI-powered productivity companion. Other apps help you plan; ZERLAY helps you execute. It breaks big tasks into small steps, builds a realistic daily plan, guides you through work in Smart Execution Mode and Focus Mode, and rewards real progress with XP, levels, achievements and streaks.",
  },
  {
    q: "Who is ZERLAY for?",
    a: "ZERLAY is designed for high school students, university students and young adults: anyone who struggles with procrastination or wants better organisation and productivity.",
  },
  {
    q: "How does the AI assistant work?",
    a: "Describe what you need to get done in your own words. The assistant uses your goals, schedule and task history to break work into steps, set priorities and plan your day, and it can suggest the next small step when you’re stuck. Nothing is added to your task list until you accept it. If the AI service is unavailable, a built-in planner still breaks tasks down. The demo on this page runs in your browser and doesn’t use your data.",
  },
  {
    q: "Is ZERLAY free?",
    a: "Yes. The Free plan includes tasks, projects, Smart Execution Mode, focus sessions, XP, levels, achievements, challenges and 5 AI requests a day. Silver, Gold and Diamond add more AI requests, weekly and monthly reports, adaptive replanning, longer analytics history and exclusive themes. See the pricing page for current prices.",
  },
  {
    q: "Can I buy a paid plan today?",
    a: "Paid plans go on sale once card payments through a licensed Azerbaijani payment provider are set up. Until then, everything in the Free plan works and nothing is charged. Paid plans are prepaid for a month or a year and never renew without you choosing to.",
    status: "In development",
  },
  {
    q: "Does XP give an advantage if I pay?",
    a: "No. XP only comes from real activity: completing tasks, finishing projects, focus sessions, achievements and challenges. Paid plans never boost XP or leaderboard rankings, and XP can’t be bought.",
  },
  {
    q: "Will ZERLAY be available on mobile?",
    a: "ZERLAY works in the browser on phones, tablets and computers. Native iOS and Android apps don’t exist yet.",
  },
  {
    q: "How do I contact you?",
    a: `Email us at ${site.email}. You can also find ZERLAY on Instagram.`,
  },
];
