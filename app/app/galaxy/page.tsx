import type { Metadata } from "next";
import { requireUser } from "@/lib/server/auth";
import { loadGalaxy } from "@/lib/server/galaxy";
import { asLocale, galaxyMessages } from "@/lib/i18n/messages";
import { GalaxyView } from "@/components/app/galaxy/GalaxyView";

export const metadata: Metadata = { title: "Galaxy" };

export default async function GalaxyPage() {
  const user = await requireUser();
  const g = await loadGalaxy(user);
  const locale = asLocale(user.locale);
  return (
    <GalaxyView
      locale={locale}
      messages={galaxyMessages(locale)}
      initial={{ levels: g.levels, balance: g.balance, streak: g.streak, daysSinceActive: g.daysSinceActive, tuning: g.tuning }}
    />
  );
}
