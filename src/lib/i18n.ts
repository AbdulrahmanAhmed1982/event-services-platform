export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";

export const isLocale = (v: string | undefined): v is Locale => v === "ar" || v === "en";
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

/** Bilingual inline translator: t("نص عربي", "English text"). Keeps both languages side by side in code. */
export type T = (ar: string, en: string) => string;
export const makeT = (l: Locale): T => (ar, en) => (l === "ar" ? ar : en);

/** Picks the localized field of a record: pick(l, card, "name") -> card.nameAr | card.nameEn */
export function pick<R extends Record<string, unknown>>(l: Locale, rec: R, base: string): string {
  const v = rec[`${base}${l === "ar" ? "Ar" : "En"}`] ?? rec[`${base}${l === "ar" ? "En" : "Ar"}`];
  return (v as string) ?? "";
}

export type Labeled = { ar: string; en: string };
export const lbl = (l: Locale, x: Labeled | undefined, fallback = "") => (x ? x[l] : fallback);
