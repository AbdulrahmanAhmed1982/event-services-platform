import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EMIRATES, KINDS, PROPOSAL_STATUS, REQUEST_TYPES, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckGroup, Checkbox, Notice, PageHeader, Section, SF, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { saveProposal } from "@/server/portal-actions";

export default async function SupplierProposals({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.profile" });
  const [rows, cards, nodes] = await Promise.all([
    db.serviceProposal.findMany({ where: { supplierId: user.supplierId! }, orderBy: { createdAt: "desc" } }),
    db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" } }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true } }),
    db.taxonomyNode.findMany({ where: { status: "APPROVED" }, orderBy: [{ kind: "asc" }, { order: "asc" }] }),
  ]);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("اقتراح خدمة", "Propose a service")} description={t("اقترح خدمة جديدة أو حصة أو توسيعاً لخدمة قائمة. يُدقق المقترح ويُمنع تكراره، ولا يُدرج قبل اعتماد المالك.", "Propose a new service, a share, or an expansion of an existing one. It's audited and de-duplicated, and isn't listed before the owner approves.")} />
      {rows.length > 0 && <Section title={t("مقترحاتي", "My proposals")}>
        <Table head={[t("المرجع", "Ref"), t("الخدمة", "Service"), t("التاريخ", "Date"), t("الحالة", "Status"), t("ملاحظة المنصة", "Platform note")]}>
          {rows.map((p) => <tr key={p.id}><Td dir="ltr">{p.ref}</Td><Td>{l === "ar" ? p.nameAr : p.nameEn}</Td><Td>{fmtDate(p.createdAt, l)}</Td><Td><StatusBadge status={p.status} map={PROPOSAL_STATUS} l={l} /></Td><Td className="text-xs">{p.auditNote ?? "—"}</Td></tr>)}
        </Table>
      </Section>}
      <Section title={t("مقترح جديد", "New proposal")}>
        <ActionForm action={saveProposal} className="space-y-4" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-3">
            <SF name="proposalType" label={t("نوع المقترح", "Type")} required defaultValue="NEW" options={[{ value: "NEW", label: t("خدمة جديدة", "New service") }, { value: "ADD_SHARE", label: t("حصة في خدمة قائمة", "Share in an existing service") }, { value: "EXPAND", label: t("توسيع خدمة قائمة", "Expand an existing service") }]} />
            <SF name="existingServiceId" label={t("الخدمة القائمة (إن وجدت)", "Existing service (if any)")} placeholder="—" options={cards.map((c) => ({ value: c.id, label: l === "ar" ? c.nameAr : c.nameEn }))} />
            <SF name="kind" label={t("النوع", "Kind")} required options={optionsOf(KINDS, l)} />
            <TF name="nameAr" label={t("الاسم (عربي)", "Name (Arabic)")} required /><TF name="nameEn" label={t("الاسم (إنجليزي)", "Name (English)")} required dir="ltr" />
            <SF name="nodeId" label={t("المجموعة المقترحة", "Suggested group")} placeholder="—" options={nodes.map((n) => ({ value: n.id, label: l === "ar" ? n.nameAr : n.nameEn }))} />
          </div>
          <TF name="description" label={t("الوصف والهدف والمخرجات", "Description, goal and outputs")} required multiline={4} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="includes" label={t("يشمل", "Includes")} multiline={3} /><TF name="excludes" label={t("لا يشمل", "Excludes")} multiline={3} />
            <TF name="checkpoints" label={t("نقاط التحقق (سطر لكل نقطة)", "Checkpoints (one per line)")} multiline={4} /><TF name="requirements" label={t("متطلبات الجهة", "Requirements from the entity")} multiline={4} />
            <TF name="durationNote" label={t("مدة الإنجاز", "Duration")} /><TF name="readiness" label={t("الجاهزية والطاقة", "Readiness & capacity")} />
            <TF name="pricingNote" label={t("ملاحظة التسعير (لا يظهر أي سعر قبل الاعتماد)", "Pricing note (no price shows before approval)")} /><TF name="licensesNote" label={t("التراخيص المتعلقة", "Related licences")} />
            <TF name="subcontracting" label={t("التعاقد من الباطن", "Subcontracting")} /><TF name="references" label={t("مراجع وأعمال سابقة", "References & past work")} />
          </div>
          <CheckGroup name="requestTypes" label={t("أنواع الطلب", "Request types")} options={optionsOf(REQUEST_TYPES, l)} cols={4} />
          <CheckGroup name="coverage" label={t("التغطية", "Coverage")} options={optionsOf(EMIRATES, l)} cols={4} />
          <Checkbox name="declaration" label={t("أقر بصحة المقترح وأنه ضمن رخصتي وتصنيفي.", "I confirm the proposal is accurate and within my licence and classification.")} />
          <Notice tone="neutral">{t("المقترح لا يعني اعتماد الخدمة أو إدراجها.", "A proposal doesn't mean the service will be approved or listed.")}</Notice>
          <SubmitButton>{t("إرسال المقترح", "Submit proposal")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
