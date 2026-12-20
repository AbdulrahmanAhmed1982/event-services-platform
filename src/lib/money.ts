import type { PlatformSettings } from "./settings";

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Platform fee for an amount, using the fee snapshot taken at initial approval (report §12.3). */
export function feeFor(amount: number, mode: string | null | undefined, value: number | null | undefined) {
  if (!mode || value == null) return 0;
  return round2(mode === "FIXED" ? Math.min(value, amount) : (amount * value) / 100);
}

export function feeLabel(s: PlatformSettings["fee"], ar: boolean) {
  if (!s.approved) return ar ? "رسم المنصة بانتظار اعتماد مالك المنصة" : "Platform fee awaiting owner approval";
  return s.mode === "PERCENT"
    ? ar ? `رسم المنصة المعلن: ${s.value}% من قيمة الطلب` : `Disclosed platform fee: ${s.value}% of the request value`
    : ar ? `رسم المنصة المعلن: ${s.value} درهم لكل طلب` : `Disclosed platform fee: AED ${s.value} per request`;
}

export function fmtMoney(n: number | string | { toString(): string } | null | undefined, locale: "ar" | "en") {
  if (n == null) return "—";
  return new Intl.NumberFormat(locale === "ar" ? "ar-AE" : "en-AE", { style: "currency", currency: "AED", maximumFractionDigits: 2 }).format(Number(n.toString()));
}
