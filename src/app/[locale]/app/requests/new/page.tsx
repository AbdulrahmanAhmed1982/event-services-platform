import Link from "next/link";
import { notFound } from "next/navigation";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { CARD_STATUS, EMIRATES, FIXED, SETTINGS_TYPES, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Field, Notice, PageHeader, SF, Section, Select, TF } from "@/components/ui";
import { saveRequest } from "@/server/request-actions";

const d = (x: Date | null | undefined) => (x ? x.toISOString().slice(0, 10) : undefined);

export default async function NewRequest({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ service?: string; supplier?: string; edit?: string; ai?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "ENTITY", perm: "request.create" });
  const sp = await searchParams;
  const s = await getSettings();
  const existing = sp.edit ? await db.serviceRequest.findFirst({ where: { id: sp.edit, entityId: user.entityId! }, include: { documents: true } }) : null;
  if (sp.edit && (!existing || !["DRAFT", "NEEDS_COMPLETION"].includes(existing.status))) notFound();
  const services = await db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" } }, orderBy: [{ node: { order: "asc" } }, { order: "asc" }], include: { node: true, suppliers: { where: { status: "APPROVED", supplier: { status: "APPROVED" } }, select: { id: true } } } });
  const pre = existing ? services.find((x) => x.id === existing.serviceId) : services.find((x) => x.slug === sp.service);
  const prefSupplier = sp.supplier ? await db.supplier.findFirst({ where: { id: sp.supplier, status: "APPROVED" } }) : null;
  const approved = user.entity?.status === "APPROVED";
  // Prefill from an AI assistant suggestion the user chose (S-04 → S-23); the user still reviews everything.
  const aiDec = !existing && sp.ai ? await db.aiDecision.findFirst({ where: { id: sp.ai, userId: user.id, kind: "ASSIST" } }) : null;
  const aiIn = (aiDec?.input ?? null) as null | { description?: string; emirate?: string; setting?: string; date?: string; audience?: number };
  const groups = [...new Set(services.map((x) => x.node.id))].map((id) => services.find((x) => x.node.id === id)!.node);

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={existing?.number ?? t("طلب خدمة", "Service request")} title={existing ? t("تعديل الطلب واستكماله", "Edit and complete the request") : t("طلب خدمة جديد", "New service request")}
        description={t("املأ ما تعرفه الآن واحفظ كمسودة، ثم أرسل للتدقيق عند الاكتمال. لا يصل الطلب لأي مورد قبل تدقيقه.", "Fill in what you know, save as a draft, then submit for audit when complete. No supplier sees it before audit.")} />
      {existing?.status === "NEEDS_COMPLETION" && existing.auditNotes && <div className="mb-5"><Notice tone="warning" title={t("ملاحظات المدقق", "Auditor notes")}>{existing.auditNotes}</Notice></div>}
      {!approved && <div className="mb-5"><Notice>{t("جهتك قيد الاعتماد: يمكنك الحفظ كمسودة، ويُفعّل الإرسال بعد الاعتماد.", "Your organisation is pending approval: you can save drafts; submitting is enabled after approval.")}</Notice></div>}
      <ActionForm action={saveRequest} className="space-y-6">
        {existing && <input type="hidden" name="id" value={existing.id} />}
        {prefSupplier && <input type="hidden" name="preferredSupplierId" value={prefSupplier.id} />}
        {aiDec && <input type="hidden" name="aiDecisionId" value={aiDec.id} />}
        {aiDec && <Notice tone="info">{t("عبّأنا بعض الحقول من وصفك للمساعد الذكي. راجعها وعدّلها؛ لن يُرسل شيء قبل أن تضغط الإرسال.", "Some fields were filled from what you told the AI assistant. Review and edit them; nothing is sent until you press submit.")}</Notice>}
        <Section title={t("1. الخدمة", "1. Service")}>
          <Field label={t("بطاقة الخدمة", "Service card")} htmlFor="serviceId" required hint={pre ? (pre.status === "OPEN" && pre.suppliers.length ? t("مفتوحة للطلب لدى موردين معتمدين.", "Open for requests with approved suppliers.") : `${CARD_STATUS[pre.status][l]} — ${FIXED.noSupplier[l]}`) : undefined}>
            <select id="serviceId" name="serviceId" required defaultValue={pre?.id ?? ""} className="field-input">
              <option value="">{t("اختر الخدمة", "Choose a service")}</option>
              {groups.map((g) => (
                <optgroup key={g.id} label={pick(l, g, "name")}>
                  {services.filter((x) => x.nodeId === g.id).map((x) => <option key={x.id} value={x.id}>{pick(l, x, "name")}{x.status === "OPEN" && x.suppliers.length ? "" : ` — ${t("غير مفتوحة بعد", "not open yet")}`}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          {pre && <p className="mt-2 text-sm text-muted">{pick(l, pre, "summary")} <Link href={`/${l}/services/${pre.slug}`} target="_blank" className="text-gold-700 underline">{t("بطاقة الخدمة", "Service card")}</Link></p>}
          {prefSupplier && <div className="mt-3"><Notice tone="neutral">{t(`طلبت هذا المورد تحديداً: ${prefSupplier.tradeName ?? prefSupplier.legalName}. يراعي المدقق تفضيلك عند الإرسال إن كان مؤهلاً.`, `You asked for this supplier: ${prefSupplier.tradeNameEn ?? prefSupplier.tradeName ?? prefSupplier.legalName}. The auditor considers your preference if eligible.`)}</Notice></div>}
        </Section>
        <Section title={t("2. الفعالية", "2. Event")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="eventName" label={t("اسم الفعالية", "Event name")} required defaultValue={existing?.eventName} />
            <TF name="eventType" label={t("نوع الفعالية", "Event type")} required defaultValue={existing?.eventType} placeholder={t("مؤتمر، مهرجان، حفل…", "Conference, festival, gala…")} />
            <TF name="eventDate" type="date" label={t("تاريخ البداية", "Start date")} defaultValue={d(existing?.eventDate) ?? aiIn?.date} />
            <TF name="eventEndDate" type="date" label={t("تاريخ النهاية", "End date")} defaultValue={d(existing?.eventEndDate)} />
            <SF name="emirate" label={t("الإمارة", "Emirate")} required options={optionsOf(EMIRATES, l)} placeholder={t("اختر", "Choose")} defaultValue={existing?.emirate ?? aiIn?.emirate ?? user.entity?.emirate} />
            <TF name="location" label={t("الموقع", "Venue / location")} required defaultValue={existing?.location} />
            <SF name="setting" label={t("داخلي / خارجي", "Indoor / outdoor")} options={optionsOf(SETTINGS_TYPES, l)} placeholder={t("اختر", "Choose")} defaultValue={existing?.setting ?? aiIn?.setting ?? undefined} />
            <TF name="audienceSize" type="number" min={0} label={t("عدد الحضور المتوقع", "Expected attendance")} defaultValue={existing?.audienceSize ?? aiIn?.audience ?? undefined} hint={t(`الفعاليات من ${s.sensitiveThresholdAudience.toLocaleString()} حاضر فأكثر تُعامل كطلب حساس يعتمده المالك.`, `Events of ${s.sensitiveThresholdAudience.toLocaleString()}+ attendees are treated as sensitive and need owner approval.`)} />
            <TF name="audienceCategories" label={t("فئات الجمهور", "Audience categories")} defaultValue={existing?.audienceCategories ?? undefined} className="sm:col-span-2" placeholder={t("عائلات، كبار شخصيات، أطفال…", "Families, VIPs, children…")} />
          </div>
        </Section>
        <Section title={t("3. النطاق والمتطلبات", "3. Scope & requirements")}>
          <div className="space-y-4">
            <TF name="scope" label={t("وصف النطاق المطلوب", "Required scope")} required multiline={5} defaultValue={existing?.scope ?? aiIn?.description} />
            <TF name="quantities" label={t("الكميات والمواصفات", "Quantities & specifications")} multiline={3} defaultValue={existing?.quantities ?? undefined} />
            <TF name="constraints" label={t("القيود والملاحظات", "Constraints & notes")} multiline={3} defaultValue={existing?.constraints ?? undefined} />
            <Checkbox name="supervisionPackage" defaultChecked={existing?.supervisionPackage} label={t("أرغب بإضافة باقة إشراف المنصة على التنفيذ (تُسعّر في العرض).", "Add the platform's delivery supervision package (priced in the offer).")} />
          </div>
        </Section>
        <Section title={t("4. جهة الاتصال والمرفقات", "4. Contact & attachments")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="contactName" label={t("مسؤول المتابعة (مسمى أو قسم)", "Follow-up contact (title or department)")} defaultValue={existing?.contactName ?? undefined} />
            <TF name="contactRole" label={t("دوره", "Role")} defaultValue={existing?.contactRole ?? undefined} />
          </div>
          <Field className="mt-4" label={t("مرفقات (مخطط الموقع، الجدول، الاشتراطات) — حتى 8 ملفات", "Attachments (site plan, schedule, requirements) — up to 8 files")} htmlFor="attachments" hint={t(`حتى ${s.attachments.maxMb} ميغابايت للملف.`, `Up to ${s.attachments.maxMb} MB each.`)}>
            <input id="attachments" name="attachments" type="file" multiple className="field-input" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" />
          </Field>
          {existing?.documents.length ? <ul className="mt-3 space-y-1 text-sm text-muted">{existing.documents.map((x) => <li key={x.id}>📎 {x.title} · {fmtDate(x.createdAt, l)}</li>)}</ul> : null}
        </Section>
        <div className="flex flex-wrap gap-3">
          <SubmitButton name="intent" value="draft" variant="outline">{t("حفظ كمسودة", "Save draft")}</SubmitButton>
          <SubmitButton name="intent" value="submit" pendingText={t("جارٍ الإرسال…", "Submitting…")}>{t("إرسال للتدقيق", "Submit for audit")}</SubmitButton>
        </div>
        <p className="text-xs text-muted">{FIXED.noPromise[l]}</p>
      </ActionForm>
    </div>
  );
}
