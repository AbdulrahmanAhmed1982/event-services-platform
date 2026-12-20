import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EMIRATES, MISSING_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { KV, Notice, PageHeader, Section, SF, TF } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { decideMissing } from "@/server/ops-actions";

export default async function MissingDetail({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const { id } = await params;
  const m = await db.missingServiceRequest.findUnique({ where: { id }, include: { entity: { select: { id: true, legalName: true } } } });
  if (!m) notFound();
  const [cards, search] = await Promise.all([
    db.serviceCard.findMany({ where: { status: "OPEN" }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true } }),
    db.supplierSearchCase.findFirst({ where: { missingRequestId: m.id } }),
  ]);
  const closed = ["AVAILABLE", "UNAVAILABLE", "CANCELLED", "CONVERTED"].includes(m.status);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/missing`} className="hover:text-gold-600">{t("الخدمات غير الموجودة", "Missing services")}</Link>} title={<span dir="ltr">{m.ref}</span>} description={<StatusBadge status={m.status} map={MISSING_STATUS} l={l} />} />
      <Section title={t("الطلب", "Request")}>
        <p className="mb-4 whitespace-pre-wrap">{m.description}</p>
        <KV items={[
          [t("الهدف", "Goal"), m.goal ?? "—"], [t("المخرجات", "Outputs"), m.outputs ?? "—"], [t("بحث عن", "Searched for"), m.searchedFor ?? "—"], [t("نوع الفعالية", "Event type"), m.eventType ?? "—"],
          [t("الموقع", "Location"), `${m.location ?? "—"} ${m.emirate ? `· ${EMIRATES[m.emirate as keyof typeof EMIRATES]?.[l] ?? m.emirate}` : ""}`], [t("تاريخ الفعالية", "Event date"), fmtDate(m.eventDate, l)],
          [t("مطلوب قبل", "Needed by"), fmtDate(m.neededBy, l)], [t("الجمهور", "Audience"), m.audience ?? "—"], [t("القيود", "Constraints"), m.constraints ?? "—"], [t("الميزانية", "Budget"), m.budgetNote ?? "—"],
          [t("المقدم", "From"), m.entity ? <Link key="e" href={`/${l}/app/admin/entities/${m.entity.id}`} className="underline">{m.entity.legalName}</Link> : <span key="g">{m.guestName} · <span dir="ltr">{m.guestEmail}</span> {m.guestPhone} {m.guestOrg}</span>],
          [t("إبلاغ عند التوفر", "Notify when available"), m.notifyOnAvailable ? t("نعم", "Yes") : t("لا", "No")],
        ]} />
      </Section>
      {m.clarification && <Notice tone="neutral" title={t("سؤال التوضيح", "Clarification question")}>{m.clarification}{m.clarificationReply && <div className="mt-2"><b>{t("الرد: ", "Reply: ")}</b>{m.clarificationReply}</div>}</Notice>}
      {search && <Notice tone="gold">{t("حالة بحث مفتوحة: ", "Search case: ")}<Link href={`/${l}/app/admin/search/${search.id}`} className="underline" dir="ltr">{search.ref}</Link></Notice>}
      {!closed && (
        <Section title={t("القرار", "Decision")}>
          <ActionForm action={decideMissing} className="space-y-4">
            <input type="hidden" name="id" value={m.id} />
            <SF name="serviceId" label={t("خدمة قائمة مطابقة (للتحويل/التوفر/البحث)", "Matching existing service (convert / available / search)")} placeholder="—" options={cards.map((c) => ({ value: c.id, label: l === "ar" ? c.nameAr : c.nameEn }))} />
            <TF name="clarification" label={t("سؤال توضيح للمقدم", "Clarification question to requester")} multiline={2} />
            <TF name="publicNote" label={t("ملاحظة تظهر للمقدم (سبب التعذر والبدائل)", "Note shown to the requester (reason & alternatives)")} multiline={3} defaultValue={m.publicNote ?? ""} />
            <div className="flex flex-wrap gap-2">
              {m.status === "RECEIVED" && <SubmitButton name="status" value="UNDER_AUDIT" size="sm" variant="outline">{t("بدء التدقيق", "Start review")}</SubmitButton>}
              <SubmitButton name="status" value="AWAITING_CLARIFICATION" size="sm" variant="outline">{t("طلب توضيح", "Ask to clarify")}</SubmitButton>
              <SubmitButton name="status" value="CONVERTED" size="sm">{t("تحويل لخدمة قائمة", "Match to existing service")}</SubmitButton>
              {m.status !== "SEARCHING" && <SubmitButton name="status" value="SEARCHING" size="sm" variant="ink">{t("فتح بحث عن مورد", "Open supplier search")}</SubmitButton>}
              <SubmitButton name="status" value="AVAILABLE" size="sm" variant="outline">{t("أصبحت متاحة", "Now available")}</SubmitButton>
              <SubmitButton name="status" value="UNAVAILABLE" size="sm" variant="ghost">{t("غير متاحة حالياً", "Unavailable")}</SubmitButton>
            </div>
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
