import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { EMIRATES, KINDS, PROPOSAL_STATUS, REQUEST_TYPES } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { KV, Notice, PageHeader, Section, SF, TF } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { decideProposal } from "@/server/ops-actions";

export default async function Proposal({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.catalogEdit" });
  const { id } = await params;
  const p = await db.serviceProposal.findUnique({ where: { id }, include: { supplier: { select: { id: true, legalName: true, status: true } } } });
  if (!p) notFound();
  const [cards, nodes] = await Promise.all([
    db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" } }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true } }),
    db.taxonomyNode.findMany({ where: { kind: p.kind }, orderBy: { order: "asc" } }),
  ]);
  const existing = cards.find((c) => c.id === p.existingServiceId);
  const owner = can(user, "admin.catalog");
  const open = !["APPROVED", "MERGED", "REJECTED"].includes(p.status);
  const typ = { NEW: t("خدمة جديدة", "New service"), ADD_SHARE: t("إضافة حصة لخدمة قائمة", "Add a share to an existing service"), EXPAND: t("توسيع خدمة قائمة", "Expand an existing service") };
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/proposals`} className="hover:text-gold-600">{t("المقترحات", "Proposals")}</Link>} title={l === "ar" ? p.nameAr : p.nameEn} description={<span className="flex gap-2"><span dir="ltr">{p.ref}</span><StatusBadge status={p.status} map={PROPOSAL_STATUS} l={l} /></span>} />
      <Section>
        <KV items={[
          [t("نوع المقترح", "Proposal type"), typ[p.proposalType as keyof typeof typ] ?? p.proposalType], [t("الخدمة القائمة", "Existing service"), existing ? (l === "ar" ? existing.nameAr : existing.nameEn) : "—"],
          [t("المورد", "Supplier"), <Link key="s" href={`/${l}/app/admin/suppliers/${p.supplier.id}`} className="underline">{p.supplier.legalName}</Link>], [t("النوع", "Kind"), KINDS[p.kind][l]],
          [t("أنواع الطلب", "Request types"), p.requestTypes.map((x) => REQUEST_TYPES[x as keyof typeof REQUEST_TYPES]?.[l] ?? x).join("، ")], [t("التغطية", "Coverage"), p.coverage.map((x) => EMIRATES[x as keyof typeof EMIRATES]?.[l] ?? x).join("، ") || "—"],
          [t("الوصف", "Description"), p.description], [t("يشمل", "Includes"), p.includes ?? "—"], [t("لا يشمل", "Excludes"), p.excludes ?? "—"], [t("نقاط التحقق", "Checkpoints"), <span key="c" className="whitespace-pre-wrap">{p.checkpoints ?? "—"}</span>],
          [t("المتطلبات", "Requirements"), p.requirements ?? "—"], [t("المدة", "Duration"), p.durationNote ?? "—"], [t("الجاهزية", "Readiness"), p.readiness ?? "—"], [t("التسعير", "Pricing"), p.pricingNote ?? "—"],
          [t("التراخيص", "Licences"), p.licensesNote ?? "—"], [t("التعاقد من الباطن", "Subcontracting"), p.subcontracting ?? "—"], [t("مراجع", "References"), p.references ?? "—"], [t("الإقرار", "Declaration"), p.declaration ? "✓" : "✗"],
        ]} />
      </Section>
      {p.auditNote && <Notice tone="neutral" title={t("ملاحظة التدقيق", "Audit note")}>{p.auditNote}</Notice>}
      {open && (
        <Section title={t("القرار", "Decision")} subtitle={t("الاعتماد ينشئ بطاقة مسودة يكملها المالك ثم يفتحها؛ ويُربط المورد بها بانتظار اعتماد الربط والتسعير.", "Approval creates a draft card the owner completes and opens; the supplier is linked pending link and pricing approval.")}>
          <ActionForm action={decideProposal} className="space-y-4">
            <input type="hidden" name="proposalId" value={p.id} />
            <TF name="note" label={t("ملاحظة / السبب", "Note / reason")} multiline={3} />
            {owner && <div className="grid gap-4 sm:grid-cols-2">
              <SF name="nodeId" label={t("المجموعة (للاعتماد كخدمة جديدة)", "Group (to approve as new)")} defaultValue={p.nodeId ?? ""} placeholder="—" options={nodes.map((n) => ({ value: n.id, label: l === "ar" ? n.nameAr : n.nameEn }))} />
              <SF name="mergedServiceId" label={t("الخدمة القائمة (للدمج)", "Existing service (to merge)")} defaultValue={p.existingServiceId ?? ""} placeholder="—" options={cards.map((c) => ({ value: c.id, label: l === "ar" ? c.nameAr : c.nameEn }))} />
            </div>}
            <div className="flex flex-wrap gap-2">
              {p.status === "SUBMITTED" && <SubmitButton name="decision" value="UNDER_AUDIT" size="sm" variant="outline">{t("بدء التدقيق", "Start audit")}</SubmitButton>}
              <SubmitButton name="decision" value="INCOMPLETE" size="sm" variant="outline">{t("طلب استكمال", "Ask to complete")}</SubmitButton>
              <SubmitButton name="decision" value="PENDING_AGREEMENT" size="sm" variant="outline">{t("قيد الاتفاق", "Pending agreement")}</SubmitButton>
              {owner && <><SubmitButton name="decision" value="APPROVED" size="sm">{t("اعتماد كخدمة جديدة", "Approve as new service")}</SubmitButton><SubmitButton name="decision" value="MERGED" size="sm" variant="ink">{t("دمج في خدمة قائمة", "Merge into existing")}</SubmitButton></>}
              <SubmitButton name="decision" value="REJECTED" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton>
            </div>
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
