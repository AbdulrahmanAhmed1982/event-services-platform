import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { requestScope } from "@/lib/requests";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { INVOICE_STATUS } from "@/lib/constants";
import { StarMark } from "@/components/ui";
import { PrintButton } from "@/components/app/print-button";

export default async function Invoice({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t, user } = await guard(params);
  const { id } = await params;
  const s = await getSettings();
  const v = await db.invoice.findFirst({ where: { id, request: requestScope(user) }, include: { request: { include: { entity: true, supplier: true, service: true } }, payments: true } });
  if (!v || (user.kind === "SUPPLIER")) notFound();
  const r = v.request;
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-line bg-white p-8 shadow-soft print:border-0 print:shadow-none">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3"><StarMark className="size-10 text-gold-500" /><div><div className="font-display text-xl">{t(s.brandNameAr, s.brandNameEn)}</div><div className="text-xs text-muted">{s.legalEntity}</div></div></div>
        <div className="text-end"><div className="font-display text-2xl">{t("فاتورة", "Invoice")}</div><div className="font-mono text-sm" dir="ltr">{v.number}</div><div className="text-xs text-muted">{fmtDate(v.createdAt, l)} · {INVOICE_STATUS[v.status]?.[l]}</div></div>
      </div>
      <div className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
        <div><div className="text-xs text-muted">{t("إلى", "Bill to")}</div><div className="font-medium">{r.entity.billingName ?? r.entity.legalName}</div><div>{r.entity.billingAddress ?? r.entity.address}</div>{r.entity.taxNumber && <div dir="ltr">TRN {r.entity.taxNumber}</div>}<div dir="ltr">{r.entity.code}</div></div>
        <div><div className="text-xs text-muted">{t("الطلب", "Request")}</div><div dir="ltr">{r.number}</div><div>{l === "ar" ? r.service.nameAr : r.service.nameEn}</div><div className="text-muted">{t("المورد المنفذ: ", "Supplier: ")}{r.supplier?.tradeName ?? r.supplier?.legalName} ({r.supplier?.code})</div></div>
      </div>
      <table className="mt-8 w-full text-sm">
        <tbody className="divide-y divide-line">
          <tr><td className="py-2">{v.label}</td><td className="py-2 text-end">{fmtMoney(v.amount, l)}</td></tr>
          <tr><td className="py-2">{t("رسم المنصة", "Platform fee")}{r.feeWhoPays === "DEDUCTED_FROM_SUPPLIER" ? t(" (يُخصم من مستحق المورد — للعلم)", " (deducted from the supplier's payout — for information)") : ""}</td><td className="py-2 text-end">{fmtMoney(v.fee, l)}</td></tr>
          <tr><td className="py-2">{t(`ضريبة القيمة المضافة على الرسم (${r.feeVatPercent ?? s.fee.vatPercent}%)`, `VAT on platform fee (${r.feeVatPercent ?? s.fee.vatPercent}%)`)}</td><td className="py-2 text-end">{fmtMoney(v.vat, l)}</td></tr>
          <tr className="font-semibold"><td className="py-3">{t("الإجمالي المستحق", "Total payable")}</td><td className="py-3 text-end font-display text-xl">{fmtMoney(v.total, l)}</td></tr>
        </tbody>
      </table>
      <p className="mt-6 text-xs text-muted">{t("ضريبة الخدمة نفسها حسب ما ورد في عرض المورد (شامل/غير شامل). هذا المستند صادر من النظام؛ تصدر الفاتورة الضريبية الرسمية من الكيان المرخص عند اكتمال تسجيله الضريبي.", "VAT on the service itself follows the supplier's offer (incl./excl.). This document is system-generated; the formal tax invoice is issued by the licensed entity once its tax registration is complete.")}</p>
      <div className="mt-6 print:hidden"><PrintButton label={t("طباعة / حفظ PDF", "Print / save as PDF")} /></div>
    </div>
  );
}
