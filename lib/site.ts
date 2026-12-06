export const site = {
  name: "ZERLAY",
  title: "ZERLAY | Your AI-Powered Productivity Companion",
  tagline: "Stop procrastinating. Start executing.",
  description:
    "ZERLAY is an AI productivity assistant for students and young adults. Break big tasks into small steps, plan realistically, focus, and track your progress.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://zerlay.co",
  email: "zerlay.co@gmail.com",
  instagram: "https://www.instagram.com/zerlay.co/",
  instagramHandle: "@zerlay.co",
} as const;

/** In-page sections. Links use plain #hash anchors so they work on any host without a page load. */
/** Landing sections in the menu. `key` is the label in messages: land.nav.<key>. */
export const nav = [
  { key: "home", id: "home" },
  { key: "features", id: "features" },
  { key: "how", id: "how-it-works" },
  { key: "about", id: "about" },
  { key: "faq", id: "faq" },
] as const;
