import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { DOC_TYPES, EMIRATES, ENTITY_STATUS, ENTITY_ROLES, ORG_TYPES, REQUEST_STATUS, statusLabel } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, KV, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { decideEntity } from "@/server/admin-actions";

export default async function AdminEntity({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.entities" });
  const { id } = await params;
  const e = await db.entity.findUnique({ where: { id }, include: {
    users: { select: { id: true, name: true, email: true, roles: true, status: true, financialLimit: true } }, documents: { orderBy: { createdAt: "desc" } },
    requests: { take: 15, orderBy: { createdAt: "desc" }, select: { id: true, number: true, eventName: true, status: true, createdAt: true } },
    acceptances: { include: { agreement: true }, orderBy: { acceptedAt: "desc" }, take: 1 },
  } });
  if (!e) notFound();
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/entities`} className="hover:text-gold-600">{t("الجهات", "Entities")}</Link>} title={e.legalName}
        description={<span className="flex gap-2"><StatusBadge status={e.status} map={ENTITY_STATUS} l={l} />{e.code && <Badge tone="gold" dot={false}><span dir="ltr">{e.code}</span></Badge>}</span>} />
      {e.statusReason && <Notice tone="warning" title={t("سبب الحالة", "Status reason")}>{e.statusReason}</Notice>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title={t("بيانات الجهة", "Entity details")} className="lg:col-span-2">
          <KV items={[
            [t("الاسم القانوني", "Legal name"), e.legalName], [t("الاسم بالإنجليزية", "English name"), e.nameEn ?? "—"], [t("النوع", "Type"), ORG_TYPES[e.orgType as keyof typeof ORG_TYPES]?.[l] ?? e.orgType],
            [t("رقم الترخيص", "Licence no."), e.licenseNumber ?? "—"], [t("الإمارة", "Emirate"), EMIRATES[e.emirate as keyof typeof EMIRATES]?.[l] ?? e.emirate], [t("العنوان", "Address"), e.address ?? "—"],
            [t("الموقع", "Website"), e.website ?? "—"], [t("الفوترة", "Billing"), `${e.billingName ?? "—"} ${e.taxNumber ? `· TRN ${e.taxNumber}` : ""}`],
            [t("التسجيل", "Registered"), fmtDate(e.createdAt, l)], [t("الاتفاقية", "Agreement"), e.acceptances[0] ? `${e.acceptances[0].agreement.version} — ${fmtDate(e.acceptances[0].acceptedAt, l)}` : t("لم تُقبل بعد", "Not accepted yet")],
          ]} />
        </Section>
        <Section title={t("القرار", "Decision")}>
          <ActionForm action={decideEntity} className="space-y-3">
            <input type="hidden" name="entityId" value={e.id} />
            <TF name="reason" label={t("السبب / الملاحظة", "Reason / note")} multiline={3} />
            <div className="flex flex-wrap gap-2">
              {e.status !== "APPROVED" && <SubmitButton name="decision" value={e.status === "SUSPENDED" ? "REACTIVATE" : "APPROVE"} size="sm">{e.status === "SUSPENDED" ? t("إعادة التفعيل", "Reactivate") : t("اعتماد وإصدار الرمز", "Approve & issue code")}</SubmitButton>}
              {["PENDING", "INCOMPLETE"].includes(e.status) && <SubmitButton name="decision" value="INCOMPLETE" size="sm" variant="outline">{t("طلب استكمال", "Ask to complete")}</SubmitButton>}
              {e.status === "APPROVED" && <ConfirmSubmit name="decision" value="SUSPEND" size="sm" variant="outline" label={t("إيقاف", "Suspend")} confirmLabel={t("تأكيد الإيقاف", "Confirm")} effect={t("لن تتمكن الجهة من إنشاء طلبات جديدة.", "The entity won't be able to create new requests.")} />}
              {["PENDING", "INCOMPLETE"].includes(e.status) && <SubmitButton name="decision" value="REJECT" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton>}
            </div>
          </ActionForm>
        </Section>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("المستخدمون", "Users")}>
          {e.users.map((u) => <div key={u.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0"><span>{u.name}<span className="block text-xs text-muted" dir="ltr">{u.email}</span></span><span className="text-xs text-muted">{u.roles.map((r) => ENTITY_ROLES[r as keyof typeof ENTITY_ROLES]?.[l] ?? r).join("، ")} · {statusLabel(u.status, l)}</span></div>)}
        </Section>
        <Section title={t("المستندات", "Documents")}>
          {e.documents.length === 0 ? <p className="text-sm text-muted">{t("لا مستندات.", "No documents.")}</p> : e.documents.map((d) => (
            <div key={d.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0"><span>{DOC_TYPES[d.docType as keyof typeof DOC_TYPES]?.[l] ?? d.docType}</span><a href={`/api/files/${d.fileId}`} target="_blank" className="inline-flex items-center gap-1 text-gold-700 underline"><FileText className="size-3.5" />{t("فتح", "Open")}</a></div>
          ))}
        </Section>
      </div>
      <Section title={t("الطلبات", "Requests")}>
        <Table head={[t("الرقم", "Number"), t("العنوان", "Title"), t("الحالة", "Status"), t("التاريخ", "Date")]} empty={t("لا طلبات", "No requests")}>
          {e.requests.map((r) => <tr key={r.id}><Td><Link href={`/${l}/app/requests/${r.id}`} dir="ltr" className="hover:text-gold-600">{r.number ?? "—"}</Link></Td><Td>{r.eventName}</Td><Td><StatusBadge status={r.status} map={REQUEST_STATUS} l={l} /></Td><Td>{fmtDate(r.createdAt, l)}</Td></tr>)}
        </Table>
      </Section>
    </div>
  );
}
