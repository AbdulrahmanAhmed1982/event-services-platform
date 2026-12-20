import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { EMIRATES, optionsOf } from "@/lib/constants";
import { eligibleSuppliers } from "@/lib/requests";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckGroup, Checkbox, Notice, PageHeader, Section, SF, TF } from "@/components/ui";
import { saveTender } from "@/server/tender-actions";

/** datetime-local value in UAE time (UTC+4, no DST). */
const dt = (x: Date | null | undefined) => (x ? new Date(x.getTime() + 4 * 3_600_000).toISOString().slice(0, 16) : undefined);

export default async function NewTender({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ edit?: string; service?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "ENTITY", perm: "tender.manage" });
  const sp = await searchParams;
  const tn = sp.edit ? await db.tender.findFirst({ where: { id: sp.edit, entityId: user.entityId! }, include: { invites: true } }) : null;
  if (sp.edit && (!tn || !["DRAFT", "NEEDS_COMPLETION"].includes(tn.status))) notFound();
  const services = await db.serviceCard.findMany({ where: { status: { in: ["OPEN", "APPROVED_CLOSED"] } }, orderBy: { nameAr: "asc" }, select: { id: true, nameAr: true, nameEn: true, slug: true } });
  const serviceId = tn?.serviceId ?? services.find((s) => s.slug === sp.service)?.id;
  const eligible = serviceId ? await eligibleSuppliers(serviceId) : [];
  const approved = user.entity?.status === "APPROVED";
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={<Link href={`/${l}/app/tenders`} className="hover:text-gold-600">{t("المناقصات", "Tenders")}</Link>} title={tn ? t("تعديل المناقصة", "Edit tender") : t("مناقصة جديدة", "New tender")}
        description={t("لا تُنشر المناقصة للموردين قبل تدقيقها واعتمادها من المنصة.", "The tender isn't published to suppliers until the platform audits and approves it.")} />
      {!approved && <Notice tone="warning">{t("لا يمكن إرسال مناقصة قبل اعتماد جهتك.", "You can't submit a tender until your organisation is approved.")}</Notice>}
      {tn?.auditNote && <Notice tone="warning" title={t("ملاحظة التدقيق", "Audit note")}>{tn.auditNote}</Notice>}
      <ActionForm action={saveTender} className="space-y-6">
        {tn && <input type="hidden" name="id" value={tn.id} />}
        <Section title={t("الخدمة والوصف", "Service & description")}>
          <div className="space-y-4">
            <SF name="serviceId" label={t("الخدمة من الدليل", "Catalogue service")} required defaultValue={serviceId} options={services.map((s) => ({ value: s.id, label: l === "ar" ? s.nameAr : s.nameEn }))} />
            <TF name="title" label={t("عنوان المناقصة", "Tender title")} required defaultValue={tn?.title} />
            <TF name="description" label={t("الشرح والهدف والمخرجات", "Description, goal and outputs")} required multiline={4} defaultValue={tn?.description} />
            <TF name="scope" label={t("النطاق والكميات والشمول والاستثناءات ونقاط التحقق ومعايير القبول", "Scope, quantities, inclusions, exclusions, checkpoints and acceptance criteria")} required multiline={5} defaultValue={tn?.scope} />
            <TF name="requirements" label={t("متطلبات الجهة والقيود", "Requirements and constraints")} multiline={3} defaultValue={tn?.requirements ?? ""} />
            <TF name="documentsNote" label={t("المستندات المطلوبة ومواعيدها", "Required documents and timing")} multiline={2} defaultValue={tn?.documentsNote ?? ""} />
          </div>
        </Section>
        <Section title={t("الفعالية والمهل", "Event & deadlines")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="location" label={t("المكان", "Location")} required defaultValue={tn?.location} />
            <SF name="emirate" label={t("الإمارة", "Emirate")} required defaultValue={tn?.emirate} options={optionsOf(EMIRATES, l)} />
            <TF name="eventDate" type="date" label={t("تاريخ الفعالية", "Event date")} defaultValue={tn?.eventDate?.toISOString().slice(0, 10)} dir="ltr" />
            <TF name="audience" label={t("الجمهور المتوقع وفئاته", "Expected audience")} defaultValue={tn?.audience ?? ""} />
            <TF name="durationDays" type="number" min="1" label={t("مدة الإنجاز المطلوبة (يوم)", "Required duration (days)")} defaultValue={tn?.durationDays?.toString()} dir="ltr" />
            <TF name="bidDeadline" type="datetime-local" label={t("موعد إغلاق العروض (توقيت الإمارات)", "Bid deadline (UAE time)")} required defaultValue={dt(tn?.bidDeadline)} dir="ltr" />
            <TF name="paymentTerms" label={t("شروط الدفع والإلغاء والتعديل", "Payment, cancellation and change terms")} defaultValue={tn?.paymentTerms ?? ""} className="sm:col-span-2" />
          </div>
        </Section>
        <Section title={t("الاختيار والإفصاح", "Selection & disclosure")}>
          <div className="space-y-4">
            <TF name="selectionCriteria" label={t("معايير الاختيار المعلنة وأوزانها (لا إلزام بأقل سعر)", "Published selection criteria and weights (no obligation to the lowest price)")} required multiline={3} defaultValue={tn?.selectionCriteria} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SF name="visibility" label={t("نطاق الظهور", "Visibility")} defaultValue={tn?.visibility ?? "CATEGORY"} options={[{ value: "CATEGORY", label: t("كل الموردين المعتمدين في التصنيف", "All approved suppliers in the category") }, { value: "INVITE", label: t("بالدعوة فقط", "Invitation only") }]} />
              <SF name="disclosureRule" label={t("قاعدة إفصاح العروض", "Bid disclosure rule")} defaultValue={tn?.disclosureRule ?? "ANONYMOUS_UNTIL_CLOSE"} options={[{ value: "ANONYMOUS_UNTIL_CLOSE", label: t("مجهولة أثناء التقديم، وتُكشف أسماء الموردين لك بعد الإغلاق", "Anonymous while open; supplier names revealed to you after closing") }, { value: "ANONYMOUS_ALWAYS", label: t("مجهولة حتى الترسية", "Anonymous until award") }]} />
            </div>
            <Checkbox name="anonymousEntity" defaultChecked={tn?.anonymousEntity} label={t("إخفاء اسم جهتنا عن الموردين", "Hide our organisation's name from suppliers")} />
            {eligible.length > 0 && <CheckGroup name="invites" label={t("الموردون المدعوون (عند اختيار «بالدعوة»)", "Invited suppliers (for invitation only)")} options={eligible.map((s) => ({ value: s.id, label: s.tradeName ?? s.legalName }))} defaults={tn?.invites.map((v) => v.supplierId) ?? []} />}
            {serviceId && eligible.length === 0 && <Notice tone="neutral">{t("لا يوجد مورد معتمد لهذه الخدمة حالياً؛ قد تنتهي المناقصة دون عروض.", "No approved supplier for this service right now; the tender may close with no bids.")}</Notice>}
          </div>
        </Section>
        <Checkbox name="declaration" label={t("أقر بصحة البيانات، وبعدم التواصل مع الموردين خارج المنصة أو التلاعب أو تنسيق الأسعار.", "I confirm the data is accurate and that I won't contact suppliers off-platform, manipulate or coordinate prices.")} />
        <div className="flex flex-wrap gap-2"><SubmitButton name="intent" value="draft" variant="outline">{t("حفظ مسودة", "Save draft")}</SubmitButton>{approved && <SubmitButton name="intent" value="submit">{t("إرسال للتدقيق", "Submit for audit")}</SubmitButton>}</div>
      </ActionForm>
    </div>
  );
}
