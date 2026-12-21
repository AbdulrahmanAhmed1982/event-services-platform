import { ListTree } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { SUPPLIER_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, Input, Notice, PageHeader, Section, SF, TF, Tabs, btnClass } from "@/components/ui";
import { saveCore } from "@/server/ops-actions";

const ST = {
  PROPOSED: ["مقترح", "Proposed"], APPROVED_FOR_CONTACT: ["معتمد للمخاطبة", "Approved for contact"], CONTACTED: ["خوطب", "Contacted"], REPLIED_NO_OFFER: ["رد دون عرض", "Replied, no offer"],
  OFFER_RECEIVED: ["عرض واصل", "Offer received"], UNDER_AGREEMENT: ["قيد الاتفاق", "Under agreement"], AGREED: ["متفق — للتسجيل", "Agreed — to onboard"], UNDELIVERABLE: ["تعذر الوصول", "Unreachable"], EXCLUDED: ["مستبعد", "Excluded"],
} as const;

export default async function Core({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string; q?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.core" });
  const sp = await searchParams;
  const owner = can(user, "admin.approveContact");
  const rows = await db.coreRecord.findMany({ where: { ...(sp.status ? { contactStatus: sp.status } : {}), ...(sp.q ? { OR: [{ companyName: { contains: sp.q, mode: "insensitive" } }, { serviceHint: { contains: sp.q, mode: "insensitive" } }] } : {}) }, orderBy: { code: "asc" }, take: 300 });
  const sups = await db.supplier.findMany({ select: { id: true, legalName: true, status: true }, orderBy: { legalName: "asc" } });
  const opts = Object.entries(ST).map(([value, v]) => ({ value, label: v[l === "ar" ? 0 : 1] }));
  const base = `/${l}/app/admin/core`;
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("القائمة الأساسية للموردين المحتملين", "Core list of potential suppliers")} description={t("سجل داخلي فقط — لا يظهر لأي جهة. لا يُخاطب أحد قبل اعتماد المالك، ولا يظهر مورد للجهات قبل التسجيل والاعتماد.", "Internal only — never shown to entities. Nobody is contacted before the owner approves, and no supplier is visible before registration and approval.")} />
      {!owner && <Notice tone="neutral">{t("«معتمد للمخاطبة» و«مستبعد» قرار المالك.", "“Approved for contact” and “Excluded” are owner decisions.")}</Notice>}
      <Tabs active={sp.status ?? "all"} items={[{ key: "all", href: base, label: t("الكل", "All") }, ...opts.slice(0, 7).map((o) => ({ key: o.value, href: `${base}?status=${o.value}`, label: o.label }))]} />
      <form className="flex gap-2">{sp.status && <input type="hidden" name="status" value={sp.status} />}<Input name="q" defaultValue={sp.q} placeholder={t("بحث", "Search")} className="max-w-xs" /><button className={btnClass("outline", "md")}>{t("بحث", "Search")}</button></form>
      <Section>
        {rows.length === 0 ? <EmptyState icon={<ListTree className="size-6" />} title={t("لا سجلات", "No records")} /> : (
          <div className="space-y-3">
            {rows.map((r) => (
              <ActionForm key={r.id} action={saveCore} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-6">
                <input type="hidden" name="id" value={r.id} />
                <div className="text-xs text-muted sm:col-span-6" dir="ltr">{r.code}</div>
                <Input name="companyName" defaultValue={r.companyName} className="sm:col-span-2" aria-label={t("اسم الشركة", "Company name")} />
                <Input name="serviceHint" defaultValue={r.serviceHint ?? ""} placeholder={t("الخدمة", "Service")} className="sm:col-span-2" />
                <select name="contactStatus" aria-label={t("حالة التواصل", "Contact status")} defaultValue={r.contactStatus} className="field-input sm:col-span-2">{opts.map((o) => <option key={o.value} value={o.value} disabled={!owner && ["APPROVED_FOR_CONTACT", "EXCLUDED"].includes(o.value) && r.contactStatus !== o.value}>{o.label}</option>)}</select>
                <Input name="share" defaultValue={r.share ?? ""} placeholder={t("الحصة", "Share")} /><Input name="classification" defaultValue={r.classification ?? ""} placeholder={t("التصنيف", "Class")} />
                <Input name="nextStep" defaultValue={r.nextStep ?? ""} placeholder={t("الخطوة التالية", "Next step")} className="sm:col-span-2" />
                <select name="supplierId" aria-label={t("حساب المورد", "Supplier account")} defaultValue={r.supplierId ?? ""} className="field-input"><option value="">{t("غير مسجل", "Not registered")}</option>{sups.map((s) => <option key={s.id} value={s.id}>{s.legalName} · {SUPPLIER_STATUS[s.status][l]}</option>)}</select>
                <SubmitButton size="sm" variant="outline">{t("حفظ", "Save")}</SubmitButton>
                <Input name="notes" defaultValue={r.notes ?? ""} placeholder={t("ملاحظات", "Notes")} className="sm:col-span-6" />
              </ActionForm>
            ))}
          </div>
        )}
      </Section>
      <Section title={t("إضافة سجل", "Add a record")}>
        <ActionForm action={saveCore} className="grid items-end gap-3 sm:grid-cols-4" resetOnSuccess>
          <input type="hidden" name="contactStatus" value="PROPOSED" />
          <TF name="companyName" label={t("الشركة", "Company")} required /><TF name="serviceHint" label={t("الخدمة", "Service")} /><TF name="share" label={t("الحصة", "Share")} />
          <SF name="classification" label={t("التصنيف", "Classification")} placeholder="—" options={[{ value: "A", label: "A" }, { value: "B", label: "B" }, { value: "C", label: "C" }]} />
          <TF name="nextStep" label={t("الخطوة التالية", "Next step")} className="sm:col-span-2" /><TF name="notes" label={t("ملاحظات", "Notes")} />
          <SubmitButton>{t("إضافة", "Add")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
