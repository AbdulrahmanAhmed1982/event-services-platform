import type { Locale } from "@/lib/i18n";
import { makeT } from "@/lib/i18n";
import type { PlatformSettings } from "@/lib/settings";
import { collectionAccount, gatewayConfigured } from "@/lib/payments";
import { otpOnScreen } from "@/lib/otp";

/** Lists what is still temporary in an early (launch) deployment, so nobody mistakes a placeholder for a final value. */
export function launchGaps(s: PlatformSettings) {
  return {
    brand: Boolean(s.brandProvisional),
    fee: Boolean(s.fee.approved && s.fee.provisional),
    bank: !collectionAccount(),
    gateway: !gatewayConfigured(),
    otp: otpOnScreen(),
  };
}

export function LaunchBanner({ l, s }: { l: Locale; s: PlatformSettings }) {
  const t = makeT(l);
  const g = launchGaps(s);
  if (!g.brand && !g.fee && !g.bank && !g.otp) return null;
  const items = [
    g.brand && t("الاسم التجاري مؤقت", "the brand name is temporary"),
    g.fee && t("رسم المنصة مؤقت وقابل للتغيير", "the platform fee is temporary and may change"),
    g.bank && t("بيانات حساب التحويل البنكي لم تُعتمد بعد، فلا تحوّل أي مبلغ حتى تظهر في فاتورتك", "the bank transfer account isn't confirmed yet, so don't transfer any money until it appears on your invoice"),
    g.gateway && t("الدفع الإلكتروني غير مفعّل", "online card payment isn't available"),
    g.otp && t("رموز التحقق تظهر على الشاشة بدل البريد مؤقتاً", "verification codes are shown on screen instead of by email for now"),
  ].filter(Boolean) as string[];
  return (
    <div role="note" className="bg-amber-100 px-4 py-2 text-center text-xs leading-relaxed text-amber-950 sm:text-sm">
      <b>{t("نسخة إطلاق أولية: ", "Early launch version: ")}</b>
      {items.join(" · ")}.
    </div>
  );
}
