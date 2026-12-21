import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { SEARCH_CASE_STATUS, optionsOf } from "@/lib/constants";
import { eligibleSuppliers } from "@/lib/requests";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Input, Notice, PageHeader, Section, SF, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { addCandidate, decideCandidate, linkSearchService, updateSearchCase } from "@/server/ops-actions";

const CAND = { PROPOSED: ["مقترح — بانتظار المالك", "Proposed — awaiting owner"], APPROVED_TO_CONTACT: ["معتمد للمخاطبة", "Approved to contact"], REJECTED: ["مرفوض", "Rejected"], CONTACTED: ["خوطب", "Contacted"], OFFER_RECEIVED: ["عرض واصل", "Offer received"], AGREED: ["متفق", "Agreed"], REGISTERED: ["سجّل كمورد", "Registered"] } as const;

export default async function SearchCase({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.search" });
  const { id } = await params;
  const c = await db.supplierSearchCase.findUnique({ where: { id }, include: { candidates: { orderBy: { createdAt: "asc" } }, request: { select: { id: true, number: true, emirate: true } } } });
  if (!c) notFound();
  const owner = can(user, "admin.approveContact");
  const [cards, eligible, suppliers, missing] = await Promise.all([
    db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" } }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true } }),
    c.serviceId ? eligibleSuppliers(c.serviceId, c.request?.emirate) : Promise.resolve([]),
    db.supplier.findMany({ where: { status: { in: ["UNDER_REVIEW", "INCOMPLETE_DOCS", "APPROVED"] } }, select: { id: true, legalName: true }, orderBy: { legalName: "asc" } }),
    c.missingRequestId ? db.missingServiceRequest.findUnique({ where: { id: c.missingRequestId }, select: { id: true, ref: true } }) : null,
  ]);
  const card = cards.find((x) => x.id === c.serviceId);
  const done = ["AVAILABLE", "UNAVAILABLE"].includes(c.status);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/search`} className="hover:text-gold-600">{t("البحث عن موردين", "Supplier search")}</Link>} title={<span dir="ltr">{c.ref}</span>} description={<StatusBadge status={c.status} map={SEARCH_CASE_STATUS} l={l} />} />
      <Section title={t("المواصفات", "Specification")}>
        <p className="whitespace-pre-wrap text-sm">{c.specs}</p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {c.request && <Link href={`/${l}/app/requests/${c.request.id}`} className="underline" dir="ltr">{c.request.number}</Link>}
          {missing && <Link href={`/${l}/app/admin/missing/${missing.id}`} className="underline" dir="ltr">{missing.ref}</Link>}
          <span>{t("الخدمة: ", "Service: ")}{card ? (l === "ar" ? card.nameAr : card.nameEn) : t("غير مرتبطة", "not linked")}</span>
        </div>
        {!done && <ActionForm action={linkSearchService} className="mt-3 flex items-end gap-2"><input type="hidden" name="caseId" value={c.id} /><SF name="serviceId" label={t("ربط بخدمة في الدليل", "Link to catalogue service")} defaultValue={c.serviceId ?? ""} options={cards.map((x) => ({ value: x.id, label: l === "ar" ? x.nameAr : x.nameEn }))} className="flex-1" /><SubmitButton size="sm" variant="outline">{t("ربط", "Link")}</SubmitButton></ActionForm>}
      </Section>

      <Section title={t("المرشحون", "Candidates")} subtitle={t("المخاطبة تتطلب اعتماد المالك أولاً؛ تُرفض أي خطوة مخاطبة قبل ذلك.", "Contact requires owner approval first; any contact step before that is refused.")}>
        <Table head={[t("الشركة", "Company"), t("المصدر / التخصص", "Source / specialty"), t("الدليل / التعارض", "Evidence / conflict"), t("الحالة", "Status"), ""]} empty={t("لا مرشحين بعد", "No candidates yet")}>
          {c.candidates.map((x) => (
            <tr key={x.id} className="align-top">
              <Td className="font-medium">{x.companyName}</Td><Td className="text-xs">{x.source}<div>{x.specialty}</div></Td><Td className="max-w-xs text-xs">{x.evidence}{x.conflict && <div className="text-warning">{t("تعارض: ", "Conflict: ")}{x.conflict}</div>}</Td>
              <Td><Badge tone={x.status === "REJECTED" ? "danger" : x.status === "PROPOSED" ? "warning" : "success"}>{CAND[x.status as keyof typeof CAND]?.[l === "ar" ? 0 : 1] ?? x.status}</Badge>{x.decisionNote && <div className="text-xs text-muted">{x.decisionNote}</div>}</Td>
              <Td className="min-w-64">{!["REJECTED", "REGISTERED"].includes(x.status) && (
                <ActionForm action={decideCandidate} className="space-y-2">
                  <input type="hidden" name="candidateId" value={x.id} />
                  <Input name="note" placeholder={t("ملاحظة", "Note")} className="py-1.5 text-xs" />
                  {x.status === "AGREED" && <select name="supplierId" aria-label={t("حساب المورد", "Supplier account")} className="field-input py-1.5 text-xs" defaultValue=""><option value="">{t("حساب المورد المسجل", "Registered supplier account")}</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.legalName}</option>)}</select>}
                  <div className="flex flex-wrap gap-1">
                    {x.status === "PROPOSED" && owner && <><SubmitButton name="decision" value="APPROVED_TO_CONTACT" size="sm">{t("اعتماد المخاطبة", "Approve contact")}</SubmitButton><SubmitButton name="decision" value="REJECTED" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton></>}
                    {x.status === "PROPOSED" && !owner && <span className="text-xs text-muted">{t("بانتظار قرار المالك", "Awaiting the owner")}</span>}
                    {x.status === "APPROVED_TO_CONTACT" && <SubmitButton name="decision" value="CONTACTED" size="sm" variant="outline">{t("تمت المخاطبة", "Contacted")}</SubmitButton>}
                    {x.status === "CONTACTED" && <SubmitButton name="decision" value="OFFER_RECEIVED" size="sm" variant="outline">{t("وصل عرض", "Offer received")}</SubmitButton>}
                    {x.status === "OFFER_RECEIVED" && <SubmitButton name="decision" value="AGREED" size="sm" variant="outline">{t("تم الاتفاق", "Agreed")}</SubmitButton>}
                    {x.status === "AGREED" && <SubmitButton name="decision" value="REGISTERED" size="sm">{t("سجّل كمورد", "Registered")}</SubmitButton>}
                  </div>
                </ActionForm>
              )}</Td>
            </tr>
          ))}
        </Table>
        {!done && <ActionForm action={addCandidate} className="mt-4 grid items-end gap-3 border-t border-line pt-4 sm:grid-cols-3" resetOnSuccess>
          <input type="hidden" name="caseId" value={c.id} />
          <TF name="companyName" label={t("الشركة", "Company")} required /><TF name="source" label={t("المصدر", "Source")} required /><TF name="specialty" label={t("التخصص", "Specialty")} />
          <TF name="evidence" label={t("دليل الملاءمة", "Evidence of fit")} className="sm:col-span-2" /><TF name="conflict" label={t("تعارض مصالح محتمل", "Possible conflict")} />
          <SubmitButton size="sm">{t("اقتراح مرشح", "Propose candidate")}</SubmitButton>
        </ActionForm>}
      </Section>

      {!done && (
        <Section title={t("تحديث الحالة", "Update status")}>
          {c.status !== "AVAILABLE" && c.serviceId && eligible.length === 0 && <Notice tone="neutral">{t("لا يوجد مورد معتمد مؤهل للخدمة بعد. سجّل المرشح كمورد واعتمده ثم عُد هنا.", "No eligible approved supplier for the service yet. Register and approve the candidate, then come back.")}</Notice>}
          <ActionForm action={updateSearchCase} className="space-y-4">
            <input type="hidden" name="caseId" value={c.id} />
            <div className="grid gap-4 sm:grid-cols-3">
              <SF name="status" label={t("الحالة", "Status")} defaultValue={c.status} options={optionsOf(SEARCH_CASE_STATUS, l).filter((o) => o.value !== "NO_SUPPLIER")} />
              <TF name="followUpAt" type="date" label={t("تاريخ المتابعة", "Follow-up date")} defaultValue={c.followUpAt?.toISOString().slice(0, 10)} dir="ltr" />
              <SF name="linkedSupplierId" label={t("المورد المتاح (للحالة «متاح»)", "Available supplier (for “available”)")} placeholder="—" options={eligible.map((s) => ({ value: s.id, label: s.tradeName ?? s.legalName }))} />
            </div>
            <TF name="publicNote" label={t("ملاحظة للجهة", "Note to the requester")} defaultValue={c.publicNote ?? ""} multiline={2} />
            <div className="grid gap-4 sm:grid-cols-2"><TF name="unavailableReason" label={t("سبب التعذر", "Reason unavailable")} defaultValue={c.unavailableReason ?? ""} multiline={2} /><TF name="alternatives" label={t("البدائل المقترحة", "Suggested alternatives")} defaultValue={c.alternatives ?? ""} multiline={2} /></div>
            <SubmitButton>{t("حفظ", "Save")}</SubmitButton>
          </ActionForm>
          <p className="mt-2 text-xs text-muted">{t("آخر تحديث: ", "Last updated: ")}{fmtDate(c.updatedAt, l, true)}</p>
        </Section>
      )}
    </div>
  );
}
