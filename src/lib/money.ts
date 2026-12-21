import type { PlatformSettings } from "./settings";

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Platform fee for an amount, using the fee snapshot taken at initial approval (report §12.3). */
export function feeFor(amount: number, mode: string | null | undefined, value: number | null | undefined) {
  if (!mode || value == null) return 0;
  return round2(mode === "FIXED" ? Math.min(value, amount) : (amount * value) / 100);
}

export function feeLabel(s: PlatformSettings["fee"], ar: boolean) {
  if (!s.approved) return ar ? "رسم المنصة بانتظار اعتماد مالك المنصة" : "Platform fee awaiting owner approval";
  const base = s.mode === "PERCENT"
    ? ar ? `رسم المنصة المعلن: ${s.value}% من قيمة الطلب` : `Disclosed platform fee: ${s.value}% of the request value`
    : ar ? `رسم المنصة المعلن: ${s.value} درهم لكل طلب` : `Disclosed platform fee: AED ${s.value} per request`;
  return s.provisional ? `${base} ${provisionalFeeNote(ar)}` : base;
}

/** Suffix shown wherever a temporary (launch) fee is displayed. */
export function provisionalFeeNote(ar: boolean) {
  return ar ? "(رسم مؤقت لفترة الإطلاق وقابل للتغيير؛ يُثبّت على الطلب عند الموافقة المبدئية)" : "(temporary launch fee, subject to change; frozen on a request at initial approval)";
}

export function fmtMoney(n: number | string | { toString(): string } | null | undefined, locale: "ar" | "en") {
  if (n == null) return "—";
  return new Intl.NumberFormat(locale === "ar" ? "ar-AE" : "en-AE", { style: "currency", currency: "AED", maximumFractionDigits: 2 }).format(Number(n.toString()));
}

export type FeeSnapshot = { mode: string | null; value: number | null; whoPays: string | null; vatPercent: number | null };

/**
 * Full price breakdown shown before approval (report §12): the offer amount, the platform fee and VAT on the fee,
 * what the client pays and what the supplier receives. Who carries the fee follows the owner's setting.
 */
export function breakdown(amount: number, f: FeeSnapshot) {
  const fee = feeFor(amount, f.mode, f.value);
  const feeVat = round2((fee * (f.vatPercent ?? 0)) / 100);
  const added = f.whoPays === "ADDED_TO_CLIENT";
  return {
    amount: round2(amount), fee, feeVat,
    clientTotal: round2(added ? amount + fee + feeVat : amount),
    supplierNet: round2(added ? amount : amount - fee - feeVat),
  };
}
