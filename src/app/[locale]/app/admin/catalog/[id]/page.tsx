import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { CARD_STATUS, statusLabel } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, Input, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { CardForm } from "@/components/admin/card-form";
import { saveCheckpointTemplate, setCardStatus } from "@/server/admin-actions";

export default async function CardPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.catalogEdit" });
  const { id } = await params;
  const created = (await searchParams).created;
  const [card, nodes] = await Promise.all([
    db.serviceCard.findUnique({ where: { id }, include: {
      checkpoints: { orderBy: { order: "asc" } }, versions: { orderBy: { version: "desc" }, take: 20 },
      suppliers: { include: { supplier: { select: { id: true, legalName: true, tradeName: true, status: true } } } }, _count: { select: { requests: true } },
    } }),
    db.taxonomyNode.findMany({ orderBy: [{ kind: "asc" }, { order: "asc" }] }),
  ]);
  if (!card) notFound();
  const owner = can(user, "admin.catalog");
  const missing = [!card.includesAr && t("يشمل", "includes"), !card.excludesAr && t("لا يشمل", "excludes"), !card.requirementsAr && t("المتطلبات", "requirements"), !card.responsibilityAr && t("المسؤولية", "responsibility"), !card.checkpoints.length && t("نقاط التحقق", "checkpoints")].filter(Boolean);
  const approvedSuppliers = card.suppliers.filter((s) => s.status === "APPROVED" && s.supplier.status === "APPROVED").length;
  const resp = (v: string | null) => ({ SUPPLIER: t("المورد", "Supplier"), ENTITY: t("الجهة", "Entity"), PLATFORM: t("المنصة", "Platform") }[v ?? ""] ?? "—");
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/catalog`} className="hover:text-gold-600">{t("دليل الخدمات", "Catalogue")}</Link>} title={l === "ar" ? card.nameAr : card.nameEn}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={card.status} map={CARD_STATUS} l={l} /><Badge tone="neutral" dot={false}><span dir="ltr">{card.code} · v{card.version}</span></Badge><span className="text-xs">{t(`${approvedSuppliers} مورد معتمد · ${card._count.requests} طلب`, `${approvedSuppliers} approved supplier(s) · ${card._count.requests} request(s)`)}</span>
          <Link href={`/${l}/services/${card.slug}`} target="_blank" className="inline-flex items-center gap-1 text-xs text-gold-700 underline"><ExternalLink className="size-3" />{t("الصفحة العامة", "Public page")}</Link></span>} />
      {created && <Notice tone="success">{t("أُنشئت البطاقة كمسودة. أكمل النطاق ونقاط التحقق ثم اطلب اعتمادها.", "Card created as a draft. Complete the scope and checkpoints, then approve it.")}</Notice>}

      <Section title={t("حالة البطاقة", "Card status")} subtitle={owner ? t("الاعتماد والفتح للطلب والإيقاف من صلاحية المالك.", "Approval, opening and suspension are owner decisions.") : t("يمكنك تعديل المحتوى؛ تغيير الحالة للمالك.", "You can edit content; status changes are the owner's.")}>
        {missing.length > 0 && <Notice tone="warning">{t("ناقص لاعتماد البطاقة: ", "Missing before approval: ")}{missing.join(l === "ar" ? "، " : ", ")}</Notice>}
        {card.status === "OPEN" && approvedSuppliers === 0 && <Notice tone="neutral">{t("البطاقة مفتوحة لكن لا يوجد مورد معتمد بعد؛ تظهر للجهات بعبارة «قيد الإعداد» وتنتقل طلباتها إلى البحث عن مورد.", "The card is open but has no approved supplier; entities see “in preparation” and requests go to supplier search.")}</Notice>}
        {owner && (
          <ActionForm action={setCardStatus} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="cardId" value={card.id} />
            <TF name="reason" label={t("السبب (مطلوب للإيقاف)", "Reason (required to suspend)")} className="min-w-64 flex-1" />
            {card.status !== "OPEN" && <SubmitButton name="status" value="OPEN" size="sm">{t("اعتماد وفتح للطلب", "Approve & open")}</SubmitButton>}
            {card.status !== "APPROVED_CLOSED" && <SubmitButton name="status" value="APPROVED_CLOSED" size="sm" variant="outline">{t("اعتماد — مغلقة للطلب", "Approve — closed")}</SubmitButton>}
            {card.status !== "INCOMPLETE" && card.status !== "OPEN" && <SubmitButton name="status" value="INCOMPLETE" size="sm" variant="ghost">{t("قيد الاستكمال", "Mark incomplete")}</SubmitButton>}
            {card.status !== "SUSPENDED" && <ConfirmSubmit name="status" value="SUSPENDED" size="sm" variant="ghost" label={t("إيقاف", "Suspend")} confirmLabel={t("تأكيد الإيقاف", "Confirm")} effect={t("تختفي البطاقة من الدليل العام ولا تُقبل عليها طلبات جديدة.", "The card disappears from the public catalogue and accepts no new requests.")} />}
          </ActionForm>
        )}
      </Section>

      <Section title={t("نقاط التحقق القياسية", "Standard checkpoints")} subtitle={t("تُنسخ إلى كل طلب عند الموافقة المبدئية، ولكل منها فاتورة مرحلية.", "Copied into each request at initial approval; each gets a stage invoice.")}>
        <div className="space-y-3">
          {card.checkpoints.map((c) => (
            <ActionForm key={c.id} action={saveCheckpointTemplate} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[4rem_1fr_1fr_8rem]">
              <input type="hidden" name="cardId" value={card.id} /><input type="hidden" name="templateId" value={c.id} />
              <Input name="order" type="number" defaultValue={c.order} dir="ltr" aria-label="order" />
              <Input name="titleAr" defaultValue={c.titleAr} aria-label="titleAr" /><Input name="titleEn" defaultValue={c.titleEn} dir="ltr" aria-label="titleEn" />
              <select name="responsible" defaultValue={c.responsible ?? "SUPPLIER"} className="field-input" aria-label="responsible"><option value="SUPPLIER">{resp("SUPPLIER")}</option><option value="ENTITY">{resp("ENTITY")}</option><option value="PLATFORM">{resp("PLATFORM")}</option></select>
              <Input name="criteriaAr" defaultValue={c.criteriaAr ?? ""} placeholder={t("معيار القبول (عربي)", "Acceptance criteria (Arabic)")} className="sm:col-span-2" />
              <Input name="criteriaEn" defaultValue={c.criteriaEn ?? ""} placeholder={t("معيار القبول (إنجليزي)", "Acceptance criteria (English)")} dir="ltr" className="sm:col-span-2" />
              <Input name="evidenceAr" defaultValue={c.evidenceAr ?? ""} placeholder={t("الدليل المطلوب (عربي)", "Required evidence (Arabic)")} className="sm:col-span-2" />
              <Input name="evidenceEn" defaultValue={c.evidenceEn ?? ""} placeholder={t("الدليل المطلوب (إنجليزي)", "Required evidence (English)")} dir="ltr" className="sm:col-span-2" />
              <div className="flex gap-2 sm:col-span-4"><SubmitButton name="op" value="save" size="sm" variant="outline">{t("حفظ", "Save")}</SubmitButton><SubmitButton name="op" value="delete" size="sm" variant="ghost">{t("حذف", "Delete")}</SubmitButton></div>
            </ActionForm>
          ))}
          <ActionForm action={saveCheckpointTemplate} className="grid items-end gap-2 rounded-xl border border-dashed border-gold-300 p-3 sm:grid-cols-[4rem_1fr_1fr_auto]" resetOnSuccess>
            <input type="hidden" name="cardId" value={card.id} /><input type="hidden" name="op" value="save" /><input type="hidden" name="responsible" value="SUPPLIER" />
            <Input name="order" type="number" defaultValue={card.checkpoints.length + 1} dir="ltr" aria-label="order" />
            <Input name="titleAr" placeholder={t("عنوان نقطة جديدة (عربي)", "New checkpoint title (Arabic)")} /><Input name="titleEn" placeholder={t("العنوان (إنجليزي)", "Title (English)")} dir="ltr" />
            <SubmitButton size="sm">{t("إضافة", "Add")}</SubmitButton>
          </ActionForm>
        </div>
      </Section>

      <CardForm card={card} nodes={nodes} l={l} t={t} />

      <Section title={t("الموردون المرتبطون", "Linked suppliers")}>
        <Table head={[t("المورد", "Supplier"), t("حالة الربط", "Link"), t("حالة المورد", "Supplier status")]} empty={t("لا موردين مرتبطين", "No linked suppliers")}>
          {card.suppliers.map((s) => <tr key={s.id}><Td><Link href={`/${l}/app/admin/suppliers/${s.supplier.id}`} className="hover:text-gold-600">{s.supplier.tradeName ?? s.supplier.legalName}</Link></Td><Td>{statusLabel(s.status, l)}</Td><Td>{s.supplier.status}</Td></tr>)}
        </Table>
      </Section>
      <Section title={t("سجل النسخ", "Version history")}>
        <Table head={[t("النسخة", "Version"), t("السبب", "Reason"), t("التاريخ", "Date")]} empty={t("لا نسخ سابقة", "No previous versions")}>
          {card.versions.map((v) => <tr key={v.id}><Td>v{v.version}</Td><Td>{v.reason}</Td><Td>{fmtDate(v.createdAt, l, true)}</Td></tr>)}
        </Table>
      </Section>
    </div>
  );
}
