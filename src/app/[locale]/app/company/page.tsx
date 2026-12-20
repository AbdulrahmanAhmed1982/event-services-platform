import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { EMIRATES, EVENT_SIZES, SUPPLIER_STATUS, LEVELS, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, CheckGroup, Checkbox, KV, PageHeader, Section, TF } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { saveCompany } from "@/server/portal-actions";

export default async function Company({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.profile" });
  const s = (await db.supplier.findUnique({ where: { id: user.supplierId! } }))!;
  const v = (x: string | number | null) => (x == null ? "" : String(x));
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("ملف المنشأة", "Company profile")} description={<span className="flex flex-wrap gap-2"><StatusBadge status={s.status} map={SUPPLIER_STATUS} l={l} />{s.code && <Badge tone="gold" dot={false}><span dir="ltr">{s.code}</span></Badge>}{s.level !== "NONE" && <Badge tone="gold">{LEVELS[s.level][l]}</Badge>}</span>} />
      <Section title={t("بيانات قانونية (تُعدّل عبر المنصة)", "Legal details (changed via the platform)")}>
        <KV items={[[t("الاسم القانوني", "Legal name"), s.legalName], [t("الشكل القانوني", "Legal form"), s.legalForm ?? "—"], [t("سنة التأسيس", "Founded"), s.foundedYear ?? "—"], [t("الإمارة", "Emirate"), EMIRATES[s.emirate as keyof typeof EMIRATES]?.[l] ?? s.emirate]]} />
        <p className="mt-3 text-xs text-muted">{t("لتغيير الاسم القانوني أو الإمارة افتح بلاغاً لخدمة المتعاملين مع المستند الداعم.", "To change the legal name or emirate, open a care case with the supporting document.")}</p>
      </Section>
      <ActionForm action={saveCompany} className="space-y-6">
        <Section title={t("الهوية والنبذة", "Identity & bio")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="tradeName" label={t("الاسم التجاري", "Trade name")} required defaultValue={v(s.tradeName)} /><TF name="tradeNameEn" label={t("الاسم التجاري (إنجليزي)", "Trade name (English)")} defaultValue={v(s.tradeNameEn)} dir="ltr" />
            <TF name="bioAr" label={t("النبذة (عربي)", "Bio (Arabic)")} multiline={4} defaultValue={v(s.bioAr)} /><TF name="bioEn" label={t("النبذة (إنجليزي)", "Bio (English)")} multiline={4} defaultValue={v(s.bioEn)} />
          </div>
        </Section>
        <Section title={t("الموقع والتغطية", "Location & coverage")}>
          <div className="grid gap-4 sm:grid-cols-2"><TF name="city" label={t("المدينة", "City")} defaultValue={v(s.city)} /><TF name="address" label={t("العنوان", "Address")} defaultValue={v(s.address)} /></div>
          <div className="mt-4 space-y-4">
            <CheckGroup name="coverage" label={t("الإمارات المغطاة", "Emirates covered")} options={optionsOf(EMIRATES, l)} defaults={s.coverage} cols={4} />
            <Checkbox name="canTravel" defaultChecked={s.canTravel} label={t("يمكن العمل خارج نطاق التغطية", "Can work outside coverage")} />
            <TF name="travelNote" label={t("ملاحظة التنقل", "Travel note")} defaultValue={v(s.travelNote)} />
          </div>
        </Section>
        <Section title={t("القدرة والجاهزية", "Capacity & readiness")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="teamSize" type="number" min="0" label={t("حجم الفريق", "Team size")} defaultValue={v(s.teamSize)} dir="ltr" /><TF name="maxConcurrent" type="number" min="0" label={t("طلبات متزامنة", "Concurrent requests")} defaultValue={v(s.maxConcurrent)} dir="ltr" /><TF name="minLeadDays" type="number" min="0" label={t("أقل مهلة (يوم)", "Min lead time (days)")} defaultValue={v(s.minLeadDays)} dir="ltr" />
            <TF name="workingHours" label={t("ساعات العمل", "Working hours")} defaultValue={v(s.workingHours)} /><TF name="urgentReadiness" label={t("الجاهزية العاجلة", "Urgent readiness")} defaultValue={v(s.urgentReadiness)} className="sm:col-span-2" />
          </div>
          <div className="mt-4 space-y-4">
            <CheckGroup name="eventSizes" label={t("أحجام الفعاليات", "Event sizes")} options={optionsOf(EVENT_SIZES, l)} defaults={s.eventSizes} cols={4} />
            <div className="grid gap-4 sm:grid-cols-2"><TF name="equipment" label={t("المعدات", "Equipment")} multiline={3} defaultValue={v(s.equipment)} /><TF name="capabilities" label={t("الإمكانات", "Capabilities")} multiline={3} defaultValue={v(s.capabilities)} /><TF name="notOffered" label={t("ما لا تقدمه", "Not offered")} multiline={2} defaultValue={v(s.notOffered)} /><TF name="pastWork" label={t("أعمال سابقة (دون أسماء عملاء دون إذنهم)", "Past work (no client names without consent)")} multiline={2} defaultValue={v(s.pastWork)} /></div>
            <TF name="conflictDisclosure" label={t("إفصاح تعارض المصالح", "Conflict-of-interest disclosure")} multiline={2} defaultValue={v(s.conflictDisclosure)} />
          </div>
        </Section>
        <Section title={t("التواصل (لدى المنصة فقط — لا يظهر للجهات)", "Contact (platform only — never shown to entities)")}>
          <div className="grid gap-4 sm:grid-cols-3"><TF name="contactEmail" type="email" label={t("البريد", "Email")} defaultValue={v(s.contactEmail)} dir="ltr" /><TF name="contactPhone" label={t("الهاتف", "Phone")} defaultValue={v(s.contactPhone)} dir="ltr" /><TF name="emergencyContact" label={t("الطوارئ", "Emergency")} defaultValue={v(s.emergencyContact)} /></div>
        </Section>
        <SubmitButton>{t("حفظ الملف", "Save profile")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
