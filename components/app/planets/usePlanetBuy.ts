"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { buyGalaxyItem } from "@/lib/actions/galaxy";
import { useFeedback } from "@/components/app/RewardProvider";

/**
 * Buying a planet through the real galaxy purchase action (server re-checks price, balance and
 * ownership with the user row locked; the purchase id makes a double click charge once).
 * One purchase at a time; the new balance comes from the server's answer.
 */
export function usePlanetBuy(initialBalance: number, initialOwned: string[]) {
  const t = useTranslations("planets");
  const router = useRouter();
  const { reward, toast } = useFeedback();
  const [balance, setBalance] = useState(initialBalance);
  const [owned, setOwned] = useState(() => new Set(initialOwned));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [justBought, setJustBought] = useState<string | null>(null);
  const lock = useRef(false);

  const buy = useCallback(async (id: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(id); setError(null);
    try {
      const res = await buyGalaxyItem(id, crypto.randomUUID());
      if (!res.ok) { setError({ id, text: res.error }); return; }
      setBalance(res.data.balance);
      setOwned((s) => new Set(s).add(id));
      setJustBought(id);
      toast("success", t("bought", { name: t(`bodies.${id}.name`) }));
      if (res.data.reward) reward(res.data.reward);
      router.refresh();
    } catch {
      setError({ id, text: t("failed") });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, [reward, router, t, toast]);

  return { balance, owned, busy, error, justBought, buy, clearError: () => setError(null) };
}
