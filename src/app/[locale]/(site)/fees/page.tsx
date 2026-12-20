import type { Metadata } from "next";
import { ctx } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { feeLabel } from "@/lib/money";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Fees · الرسوم" };

export default async function Fees({ params }: { params: Promise<{ locale: string }> }) {
  const { t, ar } = await ctx(params);
  const s = await getSettings();
  const who = s.fee.whoPays === "ADDED_TO_CLIENT" ? t("يُضاف إلى قيمة العرض ويدفعه طالب الخدمة", "Added to the offer and paid by the requester") : t("يُخصم من مستحق المورد", "Deducted from the supplier's payout");
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="animate-rise font-display text-4xl text-ink-900">{t("رسوم المنصة والشفافية", "Platform fees & transparency")}</h1>
      <p className="mt-3 text-muted">{t("يُعرض رسم المنصة والضريبة بوضوح في كل عرض قبل الموافقة، ويُثبّت على الطلب لحظة الموافقة المبدئية فلا يتغير لاحقاً.", "The platform fee and VAT are shown clearly on every offer before approval and are fixed on the request at initial approval, so they never change later.")}</p>
      <Card className="mt-8 p-6">
        <div className="text-sm text-muted">{t("الرسم الحالي", "Current fee")}</div>
        <div className="mt-1 font-display text-2xl text-ink-900">{feeLabel(s.fee, ar)}</div>
        {s.fee.approved && <div className="mt-2 text-sm text-ink-700">{who} · {t(`ضريبة القيمة المضافة ${s.fee.vatPercent}% على الرسم`, `VAT ${s.fee.vatPercent}% on the fee`)}</div>}
      </Card>
      {!s.fee.approved && <div className="mt-5"><Notice>{t("نسبة الرسم وطريقة احتسابه قرار معلق لمالك المنصة. لن تُقبل أي موافقة على عرض قبل اعتماده ونشره هنا.", "The fee rate and method are a pending owner decision. No offer approval is accepted before it is approved and published here.")}</Notice></div>}
      <ul className="mt-8 space-y-3 text-sm leading-relaxed text-ink-800">
        <li>• {t("لا رسوم مخفية ولا عمولات غير معلنة على أي طرف.", "No hidden fees or undisclosed commissions on any party.")}</li>
        <li>• {t("لا يدفع المورد رسماً للانضمام أو الظهور.", "Suppliers pay no fee to join or to be listed.")}</li>
        <li>• {t("تُحتجز الدفعة محل الاعتراض حتى الحسم، ولا يُحوّل للمورد إلا المبالغ المعتمدة.", "Payments under objection are held until resolved; only approved amounts are paid out.")}</li>
        <li>• {t("الفواتير تتضمن الرسم والضريبة بشكل منفصل.", "Invoices show the fee and VAT separately.")}</li>
      </ul>
    </div>
  );
}
