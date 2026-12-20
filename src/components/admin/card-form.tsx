import type { T } from "@/lib/i18n";
import { EMIRATES, EVENT_SIZES, KINDS, REQUEST_TYPES, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckGroup, Checkbox, Section, SF, TF } from "@/components/ui";
import { saveServiceCard } from "@/server/admin-actions";

type Card = Partial<Record<string, unknown>> & { id?: string };
const s = (c: Card, k: string) => (c[k] as string | null | undefined) ?? "";

/** Full service-card editor (S-38). Every edit of an existing card creates a version with a reason. */
export function CardForm({ card, nodes, l, t }: { card: Card; nodes: { id: string; nameAr: string; nameEn: string; kind: string }[]; l: "ar" | "en"; t: T }) {
  const pair = (k: string, ar: string, en: string, rows = 3, required = false) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <TF name={`${k}Ar`} label={`${ar} (${t("عربي", "Arabic")})`} defaultValue={s(card, `${k}Ar`)} multiline={rows} required={required} />
      <TF name={`${k}En`} label={`${en} (${t("إنجليزي", "English")})`} defaultValue={s(card, `${k}En`)} multiline={rows} required={required} />
    </div>
  );
  return (
    <ActionForm action={saveServiceCard} className="space-y-6">
      {card.id && <input type="hidden" name="cardId" value={card.id} />}
      <Section title={t("التصنيف والاسم", "Classification & name")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <SF name="kind" label={t("النوع", "Kind")} required defaultValue={s(card, "kind")} options={optionsOf(KINDS, l)} />
          <SF name="nodeId" label={t("المجموعة", "Group")} required defaultValue={s(card, "nodeId")} options={nodes.map((n) => ({ value: n.id, label: `${l === "ar" ? n.nameAr : n.nameEn} — ${KINDS[n.kind as keyof typeof KINDS]?.[l] ?? n.kind}` }))} />
          <SF name="marketingNature" label={t("طبيعة التسويق", "Marketing nature")} defaultValue={s(card, "marketingNature")} placeholder="—" options={[{ value: "A", label: t("استشاري", "Consulting") }, { value: "M", label: t("مورد", "Supplier") }, { value: "K", label: t("كلاهما", "Both") }]} />
          <TF name="nameAr" label={t("الاسم (عربي)", "Name (Arabic)")} required defaultValue={s(card, "nameAr")} />
          <TF name="nameEn" label={t("الاسم (إنجليزي)", "Name (English)")} required defaultValue={s(card, "nameEn")} dir="ltr" />
        </div>
        <div className="mt-4">{pair("summary", t("الوصف المختصر", "Summary"), t("الوصف المختصر", "Summary"), 2, true)}</div>
      </Section>
      <Section title={t("النطاق", "Scope")} subtitle={t("الحقول التالية إلزامية قبل فتح البطاقة للطلب: يشمل، لا يشمل، المتطلبات، المسؤولية، نقاط التحقق.", "Required before the card can open: includes, excludes, requirements, responsibility, checkpoints.")}>
        <div className="space-y-4">
          {pair("description", t("الوصف التفصيلي", "Description"), t("الوصف التفصيلي", "Description"), 4)}
          {pair("includes", t("ما تشمله الخدمة", "Includes"), t("ما تشمله الخدمة", "Includes"))}
          {pair("excludes", t("ما لا تشمله", "Excludes"), t("ما لا تشمله", "Excludes"))}
          {pair("requirements", t("متطلبات الطلب من الجهة", "Requirements from the entity"), t("متطلبات الطلب", "Requirements"))}
          {pair("responsibility", t("حدود المسؤولية", "Responsibility limits"), t("حدود المسؤولية", "Responsibility"))}
          {pair("documents", t("الوثائق المطلوبة من المورد", "Documents required from supplier"), t("الوثائق المطلوبة", "Required documents"), 2)}
          {pair("scopeNote", t("ملاحظة النطاق", "Scope note"), t("ملاحظة النطاق", "Scope note"), 2)}
        </div>
      </Section>
      <Section title={t("الملاءمة", "Fit")}>
        <div className="space-y-5">
          <CheckGroup name="requestTypes" label={t("أنواع الطلب", "Request types")} options={optionsOf(REQUEST_TYPES, l)} defaults={(card.requestTypes as string[]) ?? []} cols={4} />
          <CheckGroup name="eventSizes" label={t("أحجام الفعاليات", "Event sizes")} options={optionsOf(EVENT_SIZES, l)} defaults={(card.eventSizes as string[]) ?? []} cols={4} />
          <CheckGroup name="emirates" label={t("الإمارات المتاحة (فارغ = كل الإمارات)", "Emirates (empty = all)")} options={optionsOf(EMIRATES, l)} defaults={(card.emirates as string[]) ?? []} cols={4} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="durationDays" type="number" min="0" label={t("المدة التقديرية (يوم)", "Estimated duration (days)")} defaultValue={card.durationDays != null ? String(card.durationDays) : ""} dir="ltr" />
            <TF name="durationNote" label={t("ملاحظة المدة", "Duration note")} defaultValue={s(card, "durationNote")} className="sm:col-span-2" />
          </div>
          <Checkbox name="conflictCheck" defaultChecked={!!card.conflictCheck} label={t("تتطلب فحص تعارض مصالح (تجعل الطلب حساساً)", "Requires a conflict-of-interest check (makes requests sensitive)")} />
        </div>
      </Section>
      <div className="sticky bottom-4 flex flex-wrap items-end justify-end gap-3 rounded-2xl border border-line bg-paper/95 p-4 shadow-lg backdrop-blur">
        {card.id && <TF name="changeReason" label={t("سبب التعديل (يُحفظ في سجل النسخ)", "Reason for change (kept in version history)")} required className="min-w-72 flex-1" />}
        <SubmitButton>{card.id ? t("حفظ كنسخة جديدة", "Save as new version") : t("إنشاء البطاقة كمسودة", "Create card as draft")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
