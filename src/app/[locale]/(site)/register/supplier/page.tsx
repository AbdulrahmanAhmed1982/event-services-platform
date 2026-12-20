import Link from "next/link";
import { redirect } from "next/navigation";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { EMIRATES, EVENT_SIZES, KINDS, optionsOf } from "@/lib/constants";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckGroup, Checkbox, Field, Notice, SF, TF } from "@/components/ui";
import { registerSupplier } from "@/server/auth-actions";

export default async function RegisterSupplier({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await ctx(params);
  if (user) redirect(`/${l}/app`);
  const [ag, nodes, s] = await Promise.all([
    db.agreement.findFirst({ where: { type: "SUPPLIER", isCurrent: true } }),
    db.taxonomyNode.findMany({ orderBy: { order: "asc" }, include: { services: { where: { status: { not: "SUSPENDED" } }, orderBy: { order: "asc" }, select: { id: true, nameAr: true, nameEn: true } } } }),
    getSettings(),
  ]);
  const H = ({ n, children }: { n: number; children: React.ReactNode }) => <h2 className="flex items-center gap-3 font-display text-xl text-ink-900"><span className="grid size-8 place-items-center rounded-full bg-ink-900 text-sm text-gold-300">{n}</span>{children}</h2>;
  const box = "space-y-4 rounded-2xl border border-line bg-white p-6 shadow-soft";
  return (
    <AuthShell wide title={t("طلب انضمام مورد", "Supplier application")} subtitle={t("يراجع فريق المنصة الطلب والوثائق. لا تظهر للجهات ولا تستقبل طلبات قبل الاعتماد وإصدار رمز المورد (SUP).", "The platform team reviews your application and documents. You are not visible to organisations and receive no requests before approval and issue of your supplier code (SUP).")}>
      <ActionForm action={registerSupplier} className="space-y-8">
        <section className={box}>
          <H n={1}>{t("بيانات المنشأة", "Company details")}</H>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="legalName" label={t("الاسم القانوني", "Legal name")} required />
            <TF name="tradeName" label={t("الاسم التجاري", "Trade name")} required />
            <TF name="tradeNameEn" label={t("الاسم التجاري بالإنجليزية", "Trade name (English)")} dir="ltr" />
            <TF name="legalForm" label={t("الشكل القانوني", "Legal form")} />
            <TF name="foundedYear" type="number" min={1950} max={2100} label={t("سنة التأسيس", "Year founded")} />
            <SF name="emirate" label={t("إمارة المقر", "Head-office emirate")} required options={optionsOf(EMIRATES, l)} placeholder={t("اختر", "Choose")} />
            <TF name="city" label={t("المدينة", "City")} />
            <TF name="address" label={t("العنوان", "Address")} />
            <TF name="bioAr" label={t("نبذة بالعربية", "Profile (Arabic)")} multiline={3} className="sm:col-span-2" />
            <TF name="bioEn" label={t("نبذة بالإنجليزية", "Profile (English)")} multiline={3} className="sm:col-span-2" />
          </div>
        </section>
        <section className={box}>
          <H n={2}>{t("التغطية والقدرات", "Coverage & capabilities")}</H>
          <CheckGroup name="coverage" label={t("الإمارات التي تغطيها *", "Emirates you cover *")} options={optionsOf(EMIRATES, l)} cols={4} />
          <Checkbox name="canTravel" label={t("أستطيع العمل خارج نطاق تغطيتي بترتيب مسبق", "I can work beyond my coverage by prior arrangement")} />
          <CheckGroup name="eventSizes" label={t("أحجام الفعاليات المناسبة", "Suitable event sizes")} options={optionsOf(EVENT_SIZES, l)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="teamSize" type="number" min={1} label={t("حجم الفريق", "Team size")} />
            <TF name="maxConcurrent" type="number" min={1} label={t("أقصى طلبات متزامنة", "Max concurrent requests")} />
            <TF name="minLeadDays" type="number" min={0} label={t("أقل مدة إشعار (أيام)", "Minimum notice (days)")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="travelNote" label={t("ملاحظة التنقل", "Travel note")} />
            <TF name="workingHours" label={t("ساعات العمل", "Working hours")} />
            <TF name="equipment" label={t("المعدات الرئيسية", "Key equipment")} multiline={2} />
            <TF name="capabilities" label={t("القدرات التشغيلية", "Operational capabilities")} multiline={2} />
            <TF name="urgentReadiness" label={t("الجاهزية للطلبات العاجلة", "Urgent readiness")} multiline={2} />
            <TF name="notOffered" label={t("ما لا تقدمه صراحة", "What you explicitly don't offer")} multiline={2} />
            <TF name="pastWork" label={t("أعمال سابقة (دون أسماء أشخاص)", "Past work (no personal names)")} multiline={3} className="sm:col-span-2" />
          </div>
        </section>
        <section className={box}>
          <H n={3}>{t("الخدمات التي تقدمها *", "Services you offer *")}</H>
          <p className="text-sm text-muted">{t("اختر من الدليل. يعتمد فريق المنصة كل ربط خدمة على حدة. إن لم تجد خدمتك يمكنك اقتراحها بعد الاعتماد.", "Pick from the catalogue. The platform team approves each service link separately. If your service is missing, you can propose it after approval.")}</p>
          <div className="space-y-2">
            {(["CONSULTING", "EXECUTIVE", "MARKETING"] as const).map((k) => (
              <details key={k} className="group rounded-xl border border-line" open={k === "EXECUTIVE"}>
                <summary className="cursor-pointer list-none px-4 py-3 font-medium text-ink-900 marker:hidden">{KINDS[k][l]}</summary>
                <div className="space-y-4 border-t border-line p-4">
                  {nodes.filter((n) => n.kind === k).map((n) => (
                    <CheckGroup key={n.id} name="services" label={<span className="text-xs text-gold-700">{pick(l, n, "name")}</span>} options={n.services.map((sv) => ({ value: sv.id, label: pick(l, sv, "name") }))} />
                  ))}
                </div>
              </details>
            ))}
          </div>
        </section>
        <section className={box}>
          <H n={4}>{t("الوثائق", "Documents")}</H>
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="licenseNumber" label={t("رقم الرخصة التجارية", "Trade licence no.")} required dir="ltr" />
            <TF name="licenseIssuer" label={t("جهة الإصدار", "Issuing authority")} required />
            <TF name="licenseExpiry" type="date" label={t("تاريخ الانتهاء", "Expiry date")} required />
          </div>
          <Field label={t("ملف الرخصة التجارية", "Trade licence file")} htmlFor="licenseFile" required hint={t(`PDF أو صورة، حتى ${s.attachments.maxMb} ميغابايت.`, `PDF or image, up to ${s.attachments.maxMb} MB.`)}>
            <input id="licenseFile" name="licenseFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="field-input" />
          </Field>
          <Field label={t("وثائق إضافية (تأمين، تصاريح قطاعية، اعتمادات) — حتى 5 ملفات", "Additional documents (insurance, permits, accreditations) — up to 5 files")} htmlFor="extraDocs">
            <input id="extraDocs" name="extraDocs" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" className="field-input" />
          </Field>
        </section>
        <section className={box}>
          <H n={5}>{t("التواصل ومدير الحساب", "Contact & account admin")}</H>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="contactEmail" type="email" label={t("بريد المنشأة الرسمي", "Company email")} dir="ltr" />
            <TF name="contactPhone" type="tel" label={t("هاتف المنشأة", "Company phone")} required dir="ltr" placeholder="+971" />
            <TF name="emergencyContact" label={t("رقم الطوارئ التشغيلي", "Operational emergency number")} dir="ltr" />
            <div />
            <TF name="name" label={t("اسم مدير الحساب", "Account admin name")} required />
            <TF name="title" label={t("المسمى الوظيفي", "Job title")} />
            <TF name="email" type="email" label={t("بريد الدخول", "Sign-in email")} required dir="ltr" />
            <TF name="phone" type="tel" label={t("هاتف مدير الحساب", "Admin phone")} required dir="ltr" />
            <TF name="password" type="password" label={t("كلمة المرور", "Password")} hint={t("10 أحرف على الأقل تتضمن حرفاً ورقماً.", "At least 10 characters with a letter and a number.")} required dir="ltr" />
            <TF name="confirm" type="password" label={t("تأكيد كلمة المرور", "Confirm password")} required dir="ltr" />
          </div>
        </section>
        <section className="space-y-3 rounded-2xl border border-gold-300/60 bg-gold-50/50 p-6">
          <H n={6}>{t("الإفصاح والاتفاقية", "Disclosure & agreement")}</H>
          <TF name="conflictDisclosure" label={t("إفصاح عن تعارض المصالح (إن وجد)", "Conflict-of-interest disclosure (if any)")} multiline={2} />
          {ag && <Notice tone="neutral">{t(ag.summaryAr, ag.summaryEn)} <Link href={`/${l}/terms#supplier`} target="_blank" className="text-gold-700 underline">{t(`النص الكامل (نسخة ${ag.version})`, `Full text (version ${ag.version})`)}</Link></Notice>}
          <Checkbox name="declaration" label={t("أقر بصحة البيانات والوثائق، وبأن التعامل والدفع مع الجهات يتم عبر المنصة فقط.", "I declare the data and documents are accurate, and that dealings and payments with organisations happen only through the platform.")} />
          <Checkbox name="agree" label={t("قرأت اتفاقية الموردين وأقبلها نيابة عن المنشأة.", "I have read and accept the supplier agreement on behalf of the company.")} />
        </section>
        <SubmitButton size="lg" pendingText={t("جارٍ رفع الملفات والإرسال…", "Uploading and submitting…")}>{t("إرسال طلب الانضمام", "Submit application")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
