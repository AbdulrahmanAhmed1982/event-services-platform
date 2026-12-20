"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refreshes server data periodically while the tab is visible (chat, live queues). */
export function AutoRefresh({ ms = 10_000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, ms);
    return () => clearInterval(id);
  }, [router, ms]);
  return null;
}
