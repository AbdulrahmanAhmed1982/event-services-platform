import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { CASE_CATEGORY, CASE_KIND, CASE_PRIORITY, CASE_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, KV, Notice, PageHeader, Section, SF, TF, cx } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { careAssign, careReply, careStatus } from "@/server/ops-actions";

export default async function CaseDetail({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.care" });
  const { id } = await params;
  const c = await db.customerCase.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: "asc" } }, entity: { select: { id: true, legalName: true, code: true } } } });
  if (!c) notFound();
  const [staff, request] = await Promise.all([
    db.user.findMany({ where: { kind: "PLATFORM", status: "ACTIVE" }, select: { id: true, name: true, roles: true } }),
    c.requestId ? db.serviceRequest.findUnique({ where: { id: c.requestId }, select: { id: true, number: true } }) : null,
  ]);
  const careStaff = staff.filter((s) => s.roles.includes("CARE") || s.roles.includes("OWNER"));
  const sideLabel = { CUSTOMER: t("المتعامل", "Customer"), CARE: t("خدمة المتعاملين", "Customer care"), OWNER: t("إدارة المنصة", "Platform management"), INTERNAL: t("ملاحظة داخلية", "Internal note") };
  const ownerOnly = (c.status === "ESCALATED" || c.priority === "SAFETY") && !can(user, "admin.careDecide");
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/care`} className="hover:text-gold-600">{t("خدمة المتعاملين", "Customer care")}</Link>} title={<span dir="ltr">{c.ref}</span>}
        description={<span className="flex flex-wrap gap-2"><StatusBadge status={c.status} map={CASE_STATUS} l={l} /><StatusBadge status={c.priority} map={CASE_PRIORITY} l={l} /></span>} />
      {c.priority === "SAFETY" && <Notice tone="danger">{t("بلاغ سلامة: يُعالج فوراً ويحسمه المالك.", "Safety case: handle immediately; the owner decides.")}</Notice>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title={c.subject} className="lg:col-span-2">
          <div className="space-y-3">
            {c.messages.map((m) => (
              <div key={m.id} className={cx("rounded-xl border p-3 text-sm", m.side === "CUSTOMER" ? "border-line bg-ivory" : m.side === "INTERNAL" ? "border-dashed border-warning/50 bg-warning/5" : "border-gold-200 bg-gold-50/60")}>
                <div className="mb-1 flex justify-between text-xs text-muted"><span>{sideLabel[m.side as keyof typeof sideLabel] ?? m.side}</span><span>{fmtDate(m.createdAt, l, true)}</span></div>
                <p className="whitespace-pre-wrap">{m.body}</p>
                {m.fileId && <a href={`/api/files/${m.fileId}`} className="text-xs text-gold-700 underline" target="_blank">{t("مرفق", "Attachment")}</a>}
              </div>
            ))}
          </div>
          {c.status !== "RESOLVED" && (
            <ActionForm action={careReply} className="mt-5 space-y-3 border-t border-line pt-4" resetOnSuccess>
              <input type="hidden" name="caseId" value={c.id} />
              <TF name="body" label={t("الرد", "Reply")} multiline={4} required />
              <div className="flex flex-wrap gap-4"><Checkbox name="internal" label={t("ملاحظة داخلية (لا يراها المتعامل)", "Internal note (not visible to customer)")} /><Checkbox name="awaitReply" label={t("بانتظار رد المتعامل", "Awaiting customer reply")} /></div>
              <SubmitButton size="sm">{t("إرسال", "Send")}</SubmitButton>
            </ActionForm>
          )}
          {c.decision && <Notice tone="success" title={t("القرار", "Decision")}>{c.decision}</Notice>}
        </Section>
        <div className="space-y-6">
          <Section title={t("التفاصيل", "Details")}>
            <KV cols={1} items={[
              [t("النوع", "Type"), `${CASE_KIND[c.kind as keyof typeof CASE_KIND]?.[l]} · ${CASE_CATEGORY[c.category as keyof typeof CASE_CATEGORY]?.[l]}`],
              [t("المقدم", "From"), c.entity ? <Link key="e" href={`/${l}/app/admin/entities/${c.entity.id}`} className="underline">{c.entity.legalName}</Link> : `${c.guestName ?? "—"} (${t("زائر", "guest")})`],
              [t("بريد الزائر", "Guest email"), c.guestEmail ? <span key="g" dir="ltr">{c.guestEmail}</span> : "—"],
              [t("الطلب", "Request"), request ? <Link key="r" href={`/${l}/app/requests/${request.id}`} className="underline" dir="ltr">{request.number}</Link> : "—"],
              [t("رمز المورد", "Supplier code"), c.supplierCode ?? "—"], [t("الاستحقاق", "Due"), fmtDate(c.dueAt, l, true)], [t("الإنشاء", "Created"), fmtDate(c.createdAt, l, true)],
            ]} />
          </Section>
          {c.status !== "RESOLVED" && <>
            <Section title={t("الإسناد", "Assignment")}>
              <ActionForm action={careAssign} className="flex items-end gap-2">
                <input type="hidden" name="caseId" value={c.id} />
                <SF name="assigneeId" label={t("الموظف", "Staff")} defaultValue={c.assignedToId ?? ""} options={careStaff.map((s) => ({ value: s.id, label: s.name }))} className="flex-1" />
                <SubmitButton size="sm" variant="outline">{t("إسناد", "Assign")}</SubmitButton>
              </ActionForm>
            </Section>
            <Section title={t("الحسم أو التصعيد", "Resolve or escalate")}>
              {ownerOnly && <Notice tone="warning">{t("حسم هذا البلاغ من صلاحية المالك؛ يمكنك الرد والملاحظة.", "Resolving this case is the owner's decision; you can reply and add notes.")}</Notice>}
              <ActionForm action={careStatus} className="space-y-3">
                <input type="hidden" name="caseId" value={c.id} />
                <TF name="decision" label={t("القرار / سبب التصعيد", "Decision / escalation reason")} multiline={3} />
                <div className="flex flex-wrap gap-2">
                  {!ownerOnly && <SubmitButton name="status" value="RESOLVED" size="sm">{t("حسم وإبلاغ المتعامل", "Resolve & notify")}</SubmitButton>}
                  {c.status !== "ESCALATED" && <SubmitButton name="status" value="ESCALATED" size="sm" variant="outline">{t("تصعيد للمالك", "Escalate to owner")}</SubmitButton>}
                </div>
              </ActionForm>
            </Section>
          </>}
        </div>
      </div>
    </div>
  );
}
