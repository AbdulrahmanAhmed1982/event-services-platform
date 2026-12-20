import type { Metadata } from "next";
import Link from "next/link";
import { Headset, ShieldAlert, Search } from "lucide-react";
import { ctx } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { CASE_CATEGORY, CASE_KIND, CASE_PRIORITY, optionsOf } from "@/lib/constants";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Notice, SF, TF } from "@/components/ui";
import { submitCase } from "@/server/public-actions";

export const metadata: Metadata = { title: "Customer care · خدمة المتعاملين" };

export default async function Contact({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ request?: string; kind?: string }> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  const s = await getSettings();
  const h = s.deadlines.caseResponseHours;
  return (
    <AuthShell image="microphone" title={t("خدمة المتعاملين", "Customer care")} subtitle={t("شكوى أو استفسار أو مقترح. يحصل كل بلاغ على رقم ومهلة استجابة، وتتابع حالته حتى الإغلاق.", "A complaint, inquiry or suggestion. Every case gets a reference and a response deadline, and you can follow it to closure.")}
      quote={<><Headset className="mb-4 size-8 text-gold-300" />{t(`الاستجابة: عادي ${h.NORMAL} ساعة · عاجل ${h.URGENT} ساعة · سلامة ${h.SAFETY} ساعات`, `Response: normal ${h.NORMAL}h · urgent ${h.URGENT}h · safety ${h.SAFETY}h`)}</>}>
      <div className="mb-6 space-y-3">
        <Notice tone="danger" icon={<ShieldAlert className="size-4" />} title={t("حالة طارئة تهدد السلامة الآن؟", "An emergency threatening safety right now?")}>{t("اتصل فوراً بالجهات المختصة (999 للشرطة، 998 للإسعاف، 997 للدفاع المدني)، ثم أبلغنا باختيار أولوية «سلامة».", "Call the authorities immediately (999 police, 998 ambulance, 997 civil defence), then report it here with priority “Safety”.")}</Notice>
        <Link href={`/${l}/contact/track`} className="flex items-center gap-2 text-sm text-gold-700 hover:underline"><Search className="size-4" />{t("متابعة بلاغ سابق", "Track an existing case")}</Link>
      </div>
      <ActionForm action={submitCase} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SF name="kind" label={t("النوع", "Type")} required options={optionsOf(CASE_KIND, l)} defaultValue={sp.kind ?? "INQUIRY"} />
          <SF name="priority" label={t("الأولوية", "Priority")} options={optionsOf(CASE_PRIORITY, l)} defaultValue="NORMAL" />
          <SF name="category" label={t("التصنيف", "Category")} required options={optionsOf(CASE_CATEGORY, l)} placeholder={t("اختر", "Choose")} className="sm:col-span-2" />
        </div>
        <TF name="subject" label={t("الموضوع", "Subject")} required />
        <TF name="body" label={t("التفاصيل", "Details")} required multiline={5} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TF name="requestRef" label={t("رقم الطلب (إن وجد)", "Request no. (if any)")} defaultValue={sp.request} placeholder="REQ-2026-00001" dir="ltr" />
          <TF name="supplierCode" label={t("رمز المورد (إن وجد)", "Supplier code (if any)")} placeholder="SUP-2026-00001" dir="ltr" />
        </div>
        {!user && (
          <div className="grid gap-4 rounded-xl bg-ivory p-4 sm:grid-cols-2">
            <TF name="guestName" label={t("الاسم", "Name")} required />
            <TF name="guestEmail" type="email" label={t("البريد الإلكتروني", "Email")} required dir="ltr" />
            <div className="sm:col-span-2"><Checkbox name="consent" label={<>{t("أوافق على معالجة بياناتي لمتابعة البلاغ وفق ", "I consent to processing my data to handle this case under the ")}<Link href={`/${l}/privacy`} className="text-gold-700 underline">{t("سياسة الخصوصية", "privacy policy")}</Link>.</>} /></div>
          </div>
        )}
        <SubmitButton className="w-full">{t("إرسال البلاغ", "Submit")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
