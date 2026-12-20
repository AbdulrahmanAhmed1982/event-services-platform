import type { Locale } from "./i18n";
export const fmtDate = (d: Date | string | null | undefined, l: Locale, withTime = false) =>
  d ? new Intl.DateTimeFormat(l === "ar" ? "ar-AE" : "en-GB", { dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}), timeZone: "Asia/Dubai" }).format(new Date(d)) : "—";
export const fmtNum = (n: number, l: Locale) => new Intl.NumberFormat(l === "ar" ? "ar-AE" : "en-AE").format(n);
export const daysUntil = (d: Date | string) => Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);
