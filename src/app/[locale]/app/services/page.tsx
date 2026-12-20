import Link from "next/link";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { PRICE_UNITS, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Checkbox, Notice, PageHeader, Section, SF, TF, Table, Td } from "@/components/ui";
import { proposePricing, requestServiceLink } from "@/server/portal-actions";

const LINK = { PENDING: ["بانتظار اعتماد المنصة", "Awaiting platform approval", "warning"], APPROVED: ["معتمدة لك", "Approved for you", "success"], SUSPENDED: ["موقوفة", "Suspended", "danger"], REJECTED: ["مرفوضة", "Rejected", "danger"] } as const;
const PRICE = { PROPOSED: ["مقترح", "Proposed"], PENDING: ["بانتظار الاعتماد", "Pending approval"], APPROVED: ["معتمد", "Approved"], EXPIRED: ["منتهٍ/مستبدل", "Expired/replaced"], REJECTED: ["مرفوض", "Rejected"] } as const;

export default async function SupplierServices({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.profile" });
  const links = await db.supplierService.findMany({ where: { supplierId: user.supplierId! }, include: { service: true, pricing: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "asc" } });
  const others = await db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" }, id: { notIn: links.filter((x) => x.status !== "REJECTED").map((x) => x.serviceId) } }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true } });
  const k = l === "ar" ? 0 : 1;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("الخدمات والتسعير", "Services & pricing")} description={t("لا تظهر للجهات في خدمة قبل اعتماد ربطك بها، ولا يظهر سعرك قبل اعتماده. حتى ذلك تظهر عبارة «يحدد بعد اكتمال الحصر واعتماد التسعير».", "You don't appear for a service until the link is approved, and your price doesn't show until approved. Until then, “to be set after the survey and price approval” is shown.")} />
      {links.map((ss) => (
        <Section key={ss.id} title={<span className="flex flex-wrap items-center gap-2"><Link href={`/${l}/services/${ss.service.slug}`} className="hover:text-gold-600">{l === "ar" ? ss.service.nameAr : ss.service.nameEn}</Link><Badge tone={LINK[ss.status as keyof typeof LINK]?.[2] ?? "neutral"}>{LINK[ss.status as keyof typeof LINK]?.[k] ?? ss.status}</Badge></span>} subtitle={ss.share ?? undefined}>
          {ss.pricing.length > 0 && <Table head={[t("الوحدة", "Unit"), t("السعر", "Price"), t("الحد الأدنى", "Minimum"), t("صالح حتى", "Valid until"), t("الحالة", "Status")]}>
            {ss.pricing.map((p) => <tr key={p.id}><Td>{PRICE_UNITS[p.unit as keyof typeof PRICE_UNITS]?.[l]}</Td><Td>{fmtMoney(p.price, l)} {p.vatIncluded ? t("شامل الضريبة", "incl. VAT") : t("غير شامل", "excl. VAT")}</Td><Td>{p.minCharge ? fmtMoney(p.minCharge, l) : "—"}</Td><Td>{fmtDate(p.validUntil, l)}</Td><Td>{PRICE[p.status as keyof typeof PRICE]?.[k] ?? p.status}</Td></tr>)}
          </Table>}
          {ss.status === "APPROVED" && (
            <details className="mt-4 rounded-xl border border-dashed border-gold-300 p-4"><summary className="cursor-pointer text-sm font-medium text-gold-700">{t("اقتراح تسعير جديد", "Propose new pricing")}</summary>
              <ActionForm action={proposePricing} className="mt-4 space-y-3" resetOnSuccess>
                <input type="hidden" name="supplierServiceId" value={ss.id} />
                <div className="grid gap-3 sm:grid-cols-4">
                  <SF name="unit" label={t("الوحدة", "Unit")} required options={optionsOf(PRICE_UNITS, l)} />
                  <TF name="price" type="number" step="0.01" min="0" label={t("السعر (درهم)", "Price (AED)")} required dir="ltr" />
                  <TF name="minCharge" type="number" step="0.01" min="0" label={t("الحد الأدنى", "Minimum charge")} dir="ltr" />
                  <TF name="validUntil" type="date" label={t("صالح حتى", "Valid until")} dir="ltr" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2"><TF name="includes" label={t("يشمل", "Includes")} /><TF name="excludes" label={t("لا يشمل", "Excludes")} /><TF name="paymentTerms" label={t("شروط الدفع", "Payment terms")} /><TF name="cancellationTerms" label={t("شروط الإلغاء", "Cancellation terms")} /></div>
                <Checkbox name="vatIncluded" label={t("شامل ضريبة القيمة المضافة", "Includes VAT")} />
                <SubmitButton size="sm">{t("إرسال للاعتماد", "Send for approval")}</SubmitButton>
              </ActionForm>
            </details>
          )}
        </Section>
      ))}
      <Section title={t("طلب اعتماد خدمة إضافية", "Request an additional service")} subtitle={t("للخدمات غير الموجودة في الدليل استخدم «اقتراح خدمة».", "For services not in the catalogue, use “Propose a service”.")}>
        <ActionForm action={requestServiceLink} className="grid items-end gap-3 sm:grid-cols-4" resetOnSuccess>
          <SF name="serviceId" label={t("الخدمة", "Service")} required options={others.map((c) => ({ value: c.id, label: l === "ar" ? c.nameAr : c.nameEn }))} className="sm:col-span-2" />
          <TF name="share" label={t("حصتك/تخصصك الدقيق", "Your exact share/specialty")} /><TF name="durationDays" type="number" min="1" label={t("مدة الإنجاز (يوم)", "Lead time (days)")} dir="ltr" />
          <SubmitButton>{t("إرسال", "Send")}</SubmitButton>
        </ActionForm>
      </Section>
      {links.length === 0 && <Notice tone="neutral">{t("لم تُربط بأي خدمة بعد.", "You aren't linked to any service yet.")}</Notice>}
    </div>
  );
}
