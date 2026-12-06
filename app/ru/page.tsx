import { setRequestLocale } from "next-intl/server";
import { Landing, landingMetadata } from "@/components/sections/Landing";

export const metadata = landingMetadata("ru");

export default function HomeRu() {
  setRequestLocale("ru");
  return <Landing locale="ru" />;
}
