import Link from "next/link";
import { redirect } from "next/navigation";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { EMIRATES, ORG_TYPES, optionsOf } from "@/lib/constants";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Notice, SF, TF } from "@/components/ui";
import { registerEntity } from "@/server/auth-actions";

export default async function RegisterEntity({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await ctx(params);
  if (user) redirect(`/${l}/app`);
  const ag = await db.agreement.findFirst({ where: { type: "ENTITY", isCurrent: true } });
  const H = ({ n, children }: { n: number; children: React.ReactNode }) => <h2 className="flex items-center gap-3 font-display text-xl text-ink-900"><span className="grid size-8 place-items-center rounded-full bg-ink-900 text-sm text-gold-300">{n}</span>{children}</h2>;
  return (
    <AuthShell wide title={t("تسجيل جهة", "Register an organisation")} subtitle={t("يُنشأ حساب مدير الجهة الآن، وتُراجع بيانات الجهة قبل الاعتماد. يمكنك تصفح الدليل وتجهيز طلباتك أثناء المراجعة.", "Your admin account is created now; the organisation details are reviewed before approval. You can browse and prepare requests during review.")}>
      <ActionForm action={registerEntity} className="space-y-10">
        <section className="space-y-4 rounded-2xl border border-line bg-white p-6 shadow-soft">
          <H n={1}>{t("بيانات الجهة", "Organisation details")}</H>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="legalName" label={t("الاسم القانوني للجهة", "Legal name")} required />
            <TF name="nameEn" label={t("الاسم بالإنجليزية", "Name in English")} dir="ltr" />
            <SF name="orgType" label={t("نوع الجهة", "Organisation type")} required options={optionsOf(ORG_TYPES, l)} placeholder={t("اختر", "Choose")} />
            <TF name="licenseNumber" label={t("رقم الرخصة أو السجل", "Licence / registration no.")} />
            <SF name="emirate" label={t("الإمارة", "Emirate")} required options={optionsOf(EMIRATES, l)} placeholder={t("اختر", "Choose")} />
            <TF name="website" label={t("الموقع الإلكتروني", "Website")} dir="ltr" />
            <TF name="address" label={t("العنوان", "Address")} className="sm:col-span-2" />
          </div>
        </section>
        <section className="space-y-4 rounded-2xl border border-line bg-white p-6 shadow-soft">
          <H n={2}>{t("بيانات الفوترة", "Billing details")}</H>
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="billingName" label={t("اسم الفوترة", "Billing name")} />
            <TF name="taxNumber" label={t("الرقم الضريبي (TRN)", "Tax registration no. (TRN)")} dir="ltr" />
            <TF name="billingAddress" label={t("عنوان الفوترة", "Billing address")} />
          </div>
        </section>
        <section className="space-y-4 rounded-2xl border border-line bg-white p-6 shadow-soft">
          <H n={3}>{t("مدير حساب الجهة", "Organisation account admin")}</H>
          <p className="text-sm text-muted">{t("يدير المستخدمين والصلاحيات والحدود المالية داخل جهتك.", "Manages users, roles and financial limits within your organisation.")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="name" label={t("الاسم", "Full name")} required autoComplete="name" />
            <TF name="title" label={t("المسمى الوظيفي", "Job title")} />
            <TF name="email" type="email" label={t("البريد الإلكتروني الرسمي", "Work email")} required dir="ltr" autoComplete="email" />
            <TF name="phone" type="tel" label={t("الهاتف", "Phone")} required dir="ltr" placeholder="+971" autoComplete="tel" />
            <TF name="password" type="password" label={t("كلمة المرور", "Password")} hint={t("10 أحرف على الأقل تتضمن حرفاً ورقماً.", "At least 10 characters with a letter and a number.")} required dir="ltr" autoComplete="new-password" />
            <TF name="confirm" type="password" label={t("تأكيد كلمة المرور", "Confirm password")} required dir="ltr" autoComplete="new-password" />
          </div>
        </section>
        <section className="space-y-3 rounded-2xl border border-gold-300/60 bg-gold-50/50 p-6">
          <H n={4}>{t("الاتفاقية والموافقات", "Agreement & consent")}</H>
          {ag ? <Notice tone="neutral">{t(ag.summaryAr, ag.summaryEn)} <Link href={`/${l}/terms#entity`} target="_blank" className="text-gold-700 underline">{t(`قراءة النص الكامل (نسخة ${ag.version})`, `Read the full text (version ${ag.version})`)}</Link></Notice> : <Notice tone="danger">{t("لا توجد اتفاقية منشورة.", "No agreement is published.")}</Notice>}
          <Checkbox name="agree" label={t("قرأت اتفاقية استخدام الجهات وأقبلها نيابة عن جهتي، وأقر بصلاحيتي لذلك.", "I have read and accept the entity agreement on behalf of my organisation and confirm I am authorised to do so.")} />
          <Checkbox name="consent" label={<>{t("أوافق على معالجة البيانات وفق ", "I consent to data processing under the ")}<Link href={`/${l}/privacy`} target="_blank" className="text-gold-700 underline">{t("سياسة الخصوصية", "privacy policy")}</Link>.</>} />
        </section>
        <SubmitButton size="lg" pendingText={t("جارٍ الإرسال…", "Submitting…")}>{t("إنشاء الحساب وإرسال الجهة للمراجعة", "Create account and submit for review")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
