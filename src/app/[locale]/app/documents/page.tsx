import { FileText } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { daysUntil, fmtDate } from "@/lib/format";
import { DOC_STATUS, DOC_TYPES, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Field, Notice, PageHeader, Section, SF, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { uploadDocument } from "@/server/portal-actions";

export default async function Documents({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ renew?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.documents" });
  const renew = (await searchParams).renew;
  const docs = await db.document.findMany({ where: { supplierId: user.supplierId! }, orderBy: { createdAt: "desc" } });
  const sup = await db.supplier.findUnique({ where: { id: user.supplierId! }, select: { suspendedAuto: true } });
  const renewing = docs.find((d) => d.id === renew);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("الوثائق", "Documents")} description={t("تصلك تنبيهات قبل الانتهاء بـ 60 و30 و7 أيام. انتهاء وثيقة أساسية يوقف ظهورك واستقبال الطلبات تلقائياً حتى التجديد.", "You're alerted 60, 30 and 7 days before expiry. An expired essential document automatically stops your visibility and new requests until renewed.")} />
      {sup?.suspendedAuto && <Notice tone="danger">{t("حسابك موقوف آلياً لانتهاء وثيقة أساسية. ارفع النسخة المجددة.", "Your account is auto-suspended due to an expired essential document. Upload the renewed copy.")}</Notice>}
      <Section>
        <Table head={[t("الوثيقة", "Document"), t("الرقم", "Number"), t("الانتهاء", "Expiry"), t("الحالة", "Status"), ""]} empty={t("لا وثائق", "No documents")}>
          {docs.map((d) => (
            <tr key={d.id}>
              <Td>{DOC_TYPES[d.docType as keyof typeof DOC_TYPES]?.[l] ?? d.docType}{d.essential && <Badge tone="gold" className="ms-1">{t("أساسية", "Essential")}</Badge>}{d.title && <div className="text-xs text-muted">{d.title}</div>}</Td>
              <Td dir="ltr" className="text-xs">{d.number ?? "—"}</Td>
              <Td>{fmtDate(d.expiryDate, l)}{d.expiryDate && <div className={daysUntil(d.expiryDate) <= 30 ? "text-xs text-danger" : "text-xs text-muted"}>{daysUntil(d.expiryDate)} {t("يوم", "days")}</div>}</Td>
              <Td><StatusBadge status={d.status} map={DOC_STATUS} l={l} />{d.reviewNote && <div className="text-xs text-muted">{d.reviewNote}</div>}</Td>
              <Td className="whitespace-nowrap"><a href={`/api/files/${d.fileId}`} target="_blank" className="me-3 inline-flex items-center gap-1 text-xs text-gold-700 underline"><FileText className="size-3" />{t("فتح", "Open")}</a><a href={`?renew=${d.id}#upload`} className="text-xs underline">{t("تجديد", "Renew")}</a></Td>
            </tr>
          ))}
        </Table>
      </Section>
      <Section title={renewing ? t("رفع النسخة المجددة", "Upload the renewed copy") : t("رفع وثيقة", "Upload a document")}>
        <div id="upload" />
        <ActionForm action={uploadDocument} className="space-y-4" resetOnSuccess encType="multipart/form-data">
          {renewing && <input type="hidden" name="replaces" value={renewing.id} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <SF name="docType" label={t("النوع", "Type")} required defaultValue={renewing?.docType} options={optionsOf(DOC_TYPES, l).filter((o) => !["BANK_PROOF", "EVENT_FILE"].includes(o.value))} />
            <TF name="title" label={t("العنوان", "Title")} defaultValue={renewing?.title ?? ""} /><TF name="number" label={t("الرقم", "Number")} dir="ltr" />
            <TF name="issuer" label={t("جهة الإصدار", "Issuer")} /><TF name="issueDate" type="date" label={t("تاريخ الإصدار", "Issue date")} dir="ltr" /><TF name="expiryDate" type="date" label={t("تاريخ الانتهاء", "Expiry date")} dir="ltr" />
          </div>
          <TF name="scope" label={t("نطاق الوثيقة", "Scope")} />
          <Field label={t("الملف (PDF أو صورة، حتى الحد المسموح)", "File (PDF or image, within the size limit)")} required><input type="file" name="file" accept=".pdf,image/*" required className="text-sm" /></Field>
          <SubmitButton>{t("رفع للتحقق", "Upload for verification")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
