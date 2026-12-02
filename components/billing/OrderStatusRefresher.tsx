"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the order status from the server every few seconds (for up to 2 minutes) while it's pending. */
export function OrderStatusRefresher() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const i = window.setInterval(() => { n += 1; if (n > 40) window.clearInterval(i); else router.refresh(); }, 3000);
    return () => window.clearInterval(i);
  }, [router]);
  return null;
}
