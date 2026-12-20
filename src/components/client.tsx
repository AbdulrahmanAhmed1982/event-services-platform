"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Adds .is-in to .reveal elements as they scroll into view. */
export function RevealInit() {
  const pathname = usePathname();
  useEffect(() => {
    document.documentElement.classList.add("js");
    const els = document.querySelectorAll(".reveal:not(.is-in)");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);
  return null;
}

/** Switches language while keeping the current path and query (report §21: keep context). Unsaved inputs are kept in sessionStorage by DraftKeeper. */
export function LocaleSwitch({ locale, label }: { locale: "ar" | "en"; label: string }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <button type="button" onClick={() => {
      saveDrafts();
      const other = locale === "ar" ? "en" : "ar";
      const next = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${other}`) + window.location.search;
      document.cookie = `locale=${other};path=/;max-age=31536000;samesite=lax`;
      router.push(next);
    }} className="rounded-full border border-current/20 px-3 py-1.5 text-xs font-semibold tracking-wide transition hover:border-gold-400 hover:text-gold-400">
      {label}
    </button>
  );
}

function saveDrafts() {
  const data: Record<string, string> = {};
  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("form [name]").forEach((el) => {
    if (el instanceof HTMLInputElement && (el.type === "password" || el.type === "file" || el.type === "hidden")) return;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) { if (el.checked) data[`${el.name}::${el.value}`] = "1"; return; }
    if (el.value) data[el.name] = el.value;
  });
  sessionStorage.setItem("draft:" + window.location.pathname.replace(/^\/(ar|en)/, ""), JSON.stringify(data));
}

/** Restores form values saved before a language switch. */
export function DraftKeeper() {
  const pathname = usePathname();
  useEffect(() => {
    const key = "draft:" + pathname.replace(/^\/(ar|en)/, "");
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    const data = JSON.parse(raw) as Record<string, string>;
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("form [name]").forEach((el) => {
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) { el.checked = Boolean(data[`${el.name}::${el.value}`]); return; }
      if (data[el.name] !== undefined && !(el instanceof HTMLInputElement && (el.type === "password" || el.type === "file" || el.type === "hidden"))) el.value = data[el.name];
    });
  }, [pathname]);
  return null;
}

/** Animated counter for stats. */
export function CountUp({ to, duration = 1600 }: { to: number; duration?: number }) {
  useEffect(() => {}, []);
  return <span data-countup={to} suppressHydrationWarning ref={(el) => {
    if (!el || el.dataset.done) return;
    el.dataset.done = "1";
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const fmt = new Intl.NumberFormat(document.documentElement.lang === "ar" ? "ar-AE" : "en-AE");
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / duration);
        el.textContent = fmt.format(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    io.observe(el);
  }}>{to}</span>;
}
