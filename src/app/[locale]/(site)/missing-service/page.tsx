import type { Metadata } from "next";
import Link from "next/link";
import { ctx } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { EMIRATES, SETTINGS_TYPES, optionsOf } from "@/lib/constants";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Notice, SF, TF, ButtonLink } from "@/components/ui";
import { submitMissingService } from "@/server/public-actions";

export const metadata: Metadata = { title: "Request a missing service · طلب خدمة غير موجودة" };

export default async function Missing({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ service?: string; q?: string }> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  const s = await getSettings();
  if (!user && !s.visibility.visitorMissingServiceForm) {
    return <AuthShell title={t("طلب خدمة غير موجودة", "Request a missing service")}><Notice>{t("هذا النموذج متاح للمستخدمين المسجلين.", "This form is available to registered users.")}</Notice><ButtonLink className="mt-4" href={`/${l}/login`}>{t("سجّل الدخول", "Sign in")}</ButtonLink></AuthShell>;
  }
  return (
    <AuthShell image="event-hall" title={t("طلب خدمة غير موجودة", "Request a missing service")} subtitle={t("صف ما تحتاجه بلغتك. نراجعه ونبحث عن مورد مناسب ونبلغك بالنتيجة. الاستلام لا يعني توفر الخدمة ولا يُرسل طلبك لأي مورد قبل التدقيق.", "Describe what you need in your own words. We review it, search for a suitable supplier and tell you the outcome. Receipt does not mean availability, and nothing is sent to any supplier before review.")}
      quote={t("كل حاجة غير ملباة اليوم قد تصبح خدمة معتمدة غداً.", "Every unmet need today can become an approved service tomorrow.")}>
      <ActionForm action={submitMissingService} className="space-y-4" resetOnSuccess>
        <TF name="description" label={t("ما الخدمة التي تحتاجها؟", "What service do you need?")} required multiline={4} defaultValue={sp.service ? t(`أرغب في خدمة: ${sp.service}`, `I'm interested in: ${sp.service}`) : sp.q} />
        <TF name="goal" label={t("الهدف من الخدمة", "Goal")} />
        <TF name="outputs" label={t("المخرجات المتوقعة", "Expected outputs")} multiline={2} />
        <TF name="searchedFor" label={t("ماذا بحثت عنه في الدليل؟", "What did you search for?")} defaultValue={sp.q} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TF name="eventType" label={t("نوع الفعالية", "Event type")} />
          <SF name="emirate" label={t("الإمارة", "Emirate")} options={optionsOf(EMIRATES, l)} placeholder={t("اختر", "Choose")} />
          <TF name="location" label={t("الموقع", "Location")} />
          <SF name="setting" label={t("داخلي / خارجي", "Indoor / outdoor")} options={optionsOf(SETTINGS_TYPES, l)} placeholder={t("اختر", "Choose")} />
          <TF name="eventDate" type="date" label={t("تاريخ الفعالية", "Event date")} />
          <TF name="neededBy" type="date" label={t("تحتاجها قبل", "Needed by")} />
          <TF name="audience" label={t("الجمهور المتوقع", "Expected audience")} />
          <TF name="budgetNote" label={t("ملاحظة الميزانية (اختياري)", "Budget note (optional)")} />
        </div>
        <TF name="constraints" label={t("قيود أو متطلبات خاصة", "Constraints or special requirements")} multiline={2} />
        {!user && (
          <div className="grid gap-4 rounded-xl bg-ivory p-4 sm:grid-cols-2">
            <TF name="guestName" label={t("الاسم", "Name")} required />
            <TF name="guestEmail" type="email" label={t("البريد الإلكتروني", "Email")} required dir="ltr" />
            <TF name="guestPhone" type="tel" label={t("الهاتف", "Phone")} dir="ltr" />
            <TF name="guestOrg" label={t("الجهة", "Organisation")} />
          </div>
        )}
        <Checkbox name="notifyOnAvailable" defaultChecked label={t("أبلغني عند توفر الخدمة أو مورد مناسب", "Notify me when the service or a suitable supplier becomes available")} />
        <Checkbox name="consent" label={<>{t("أوافق على معالجة بيانات الطلب وفق ", "I consent to processing this request under the ")}<Link href={`/${l}/privacy`} className="text-gold-700 underline">{t("سياسة الخصوصية", "privacy policy")}</Link>.</>} />
        <SubmitButton className="w-full">{t("إرسال الطلب", "Submit request")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
