import { setRequestLocale } from "next-intl/server";
import { Landing, landingMetadata } from "@/components/sections/Landing";

export const metadata = landingMetadata("en");

export default function Home() {
  setRequestLocale("en");
  return <Landing locale="en" />;
}
