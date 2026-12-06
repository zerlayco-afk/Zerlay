import { setRequestLocale } from "next-intl/server";
import { Landing, landingMetadata } from "@/components/sections/Landing";

export const metadata = landingMetadata("az");

export default function HomeAz() {
  setRequestLocale("az");
  return <Landing locale="az" />;
}
