import { ScrollText, Settings2 } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { feeLabel } from "@/lib/money";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Checkbox, Notice, PageHeader, Section, SF, TF, Table, Td, Tabs } from "@/components/ui";
import { launchGaps } from "@/components/site/launch-banner";
import { publishAgreement, runJobsNow, saveSettingsAction } from "@/server/admin-actions";

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.settings" });
  const tab = (await searchParams).tab === "agreements" ? "agreements" : "general";
  const s = await getSettings();
  const base = `/${l}/app/admin/settings`;
  return (
    <div className="max-w-5xl">
      <PageHeader eyebrow={t("إعدادات المنصة", "Platform settings")} title={t("الإعدادات والاتفاقيات", "Settings & agreements")}
        description={t("القيم التي تركها التقرير «معلقة القرار» تبقى غير مفعلة حتى يحددها المالك هنا. كل تغيير يُسجل في سجل التدقيق مع القيم السابقة.", "Values the report left “pending decision” stay inactive until the owner sets them here. Every change is audited with the previous values.")} />
      <Tabs active={tab} items={[{ key: "general", href: base, label: t("الإعدادات العامة", "General") }, { key: "agreements", href: `${base}?tab=agreements`, label: t("الاتفاقيات", "Agreements") }]} />
      {tab === "general" ? <General s={s} l={l} t={t} /> : <Agreements l={l} t={t} />}
      {tab === "general" && (
        <Section className="mt-6" title={t("المهام المجدولة", "Scheduled jobs")} subtitle={t("تنبيهات انتهاء المستندات والإيقاف التلقائي، ومهل الرد وصلاحية العروض، وإغلاق المناقصات، وتنبيهات البحث المحفوظ، وتنظيف الجلسات. تعمل تلقائياً عبر /api/cron مع CRON_SECRET، ويمكن تشغيلها يدوياً هنا.", "Document expiry alerts and auto-suspension, response deadlines and offer validity, tender closing, saved-search alerts and session cleanup. They run automatically via /api/cron with CRON_SECRET, and can be run manually here.")}>
          {!process.env.CRON_SECRET && <div className="mb-3"><Notice tone="warning">{t("لم يُضبط CRON_SECRET؛ لن تعمل المهام تلقائياً حتى يُضبط ويُجدول الاستدعاء.", "CRON_SECRET isn't set; jobs won't run automatically until it is set and the call is scheduled.")}</Notice></div>}
          <ActionForm action={runJobsNow}><SubmitButton variant="outline" pendingText={t("جارٍ التشغيل…", "Running…")}>{t("شغّل المهام الآن", "Run jobs now")}</SubmitButton></ActionForm>
        </Section>
      )}
    </div>
  );
}

function General({ s, l, t }: { s: Awaited<ReturnType<typeof getSettings>>; l: "ar" | "en"; t: (a: string, e: string) => string }) {
  return (
    <ActionForm action={saveSettingsAction} className="space-y-6">
      <LaunchValues s={s} t={t} />
      {!s.fee.approved && <Notice tone="warning" title={t("رسم المنصة غير معتمد", "Platform fee not approved")}>{t("لن تتمكن أي جهة من الموافقة المبدئية على عرض حتى تعتمد قيمة الرسم وطريقة احتسابه.", "No entity can give initial approval to an offer until you approve the fee value and method.")}</Notice>}
      <Section title={t("الهوية والترخيص", "Identity & licensing")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TF name="brandNameAr" label={t("الاسم التجاري (عربي)", "Brand name (Arabic)")} defaultValue={s.brandNameAr} required />
          <TF name="brandNameEn" label={t("الاسم التجاري (إنجليزي)", "Brand name (English)")} defaultValue={s.brandNameEn} required dir="ltr" />
          <TF name="legalEntity" label={t("الكيان القانوني المرخص", "Licensed legal entity")} defaultValue={s.legalEntity} required />
          <div className="sm:col-span-2"><Checkbox name="brandProvisional" defaultChecked={Boolean(s.brandProvisional)} label={t("الاسم التجاري مؤقت (يُعرض للزوار أنه مؤقت). ألغِ التحديد بعد اعتماد الاسم النهائي.", "The brand name is temporary (visitors are told so). Untick once the final name is approved.")} /></div>
          <div className="self-end"><Checkbox name="commercialPermitIssued" defaultChecked={s.commercialPermitIssued} label={t("صدر الترخيص التجاري للمنصة", "The platform's commercial licence has been issued")} /></div>
        </div>
      </Section>
      <Section title={t("رسم المنصة", "Platform fee")} subtitle={t("يُعرض دائماً قبل الموافقة، ويُثبّت على الطلب عند الموافقة المبدئية فلا يتأثر بتعديل لاحق.", "Always disclosed before approval, and frozen on the request at initial approval so later changes don't affect it.")}>
        <p className="mb-4 text-sm">{t("الحالي: ", "Current: ")}<b>{feeLabel(s.fee, l === "ar")}</b> {s.fee.approved ? <Badge tone="success">{t("معتمد", "Approved")}</Badge> : <Badge tone="warning">{t("غير معتمد", "Not approved")}</Badge>}</p>
        <div className="grid gap-4 sm:grid-cols-4">
          <SF name="feeMode" label={t("طريقة الاحتساب", "Method")} defaultValue={s.fee.mode} options={[{ value: "PERCENT", label: t("نسبة مئوية", "Percentage") }, { value: "FIXED", label: t("مبلغ ثابت (درهم)", "Fixed amount (AED)") }]} />
          <TF name="feeValue" type="number" step="0.01" min="0" label={t("القيمة", "Value")} defaultValue={String(s.fee.value)} dir="ltr" />
          <TF name="vatPercent" type="number" step="0.01" min="0" label={t("ضريبة القيمة المضافة على الرسم %", "VAT on fee %")} defaultValue={String(s.fee.vatPercent)} dir="ltr" />
          <SF name="whoPays" label={t("من يتحمل الرسم", "Who pays")} defaultValue={s.fee.whoPays} options={[{ value: "ADDED_TO_CLIENT", label: t("يضاف على الجهة", "Added to the client") }, { value: "DEDUCTED_FROM_SUPPLIER", label: t("يخصم من المورد", "Deducted from supplier") }]} />
        </div>
        <div className="mt-4"><Checkbox name="feeApproved" defaultChecked={s.fee.approved} label={t("أعتمد قيمة الرسم وطريقة احتسابه وأوافق على تفعيلها", "I approve this fee value and method and enable it")} /></div>
        <div className="mt-2"><Checkbox name="feeProvisional" defaultChecked={Boolean(s.fee.provisional)} label={t("رسم مؤقت لفترة الإطلاق (يُعرض بجانبه أنه مؤقت). ألغِ التحديد بعد اعتماد الرسم النهائي.", "Temporary launch fee (shown as temporary wherever it appears). Untick once the final fee is approved.")} /></div>
        <div className="mt-4 max-w-sm"><SF name="paymentModel" label={t("نموذج الدفع", "Payment model")} defaultValue={s.paymentModel} options={[
          { value: "CLIENT_PAYS_PLATFORM", label: t("الجهة تدفع للمنصة ثم تحوّل للمورد", "Client pays platform, platform pays supplier") },
          { value: "CLIENT_PAYS_SUPPLIER", label: t("الجهة تدفع للمورد مباشرة ويُحصّل الرسم", "Client pays supplier; fee collected") },
          { value: "SPLIT_GATEWAY", label: t("تقسيم آلي عبر بوابة الدفع (يتطلب مزوداً)", "Automatic split via gateway (needs a provider)") },
        ]} /></div>
      </Section>
      <Section title={t("ما يظهر للزائر", "Visitor visibility")}>
        <div className="grid gap-2 sm:grid-cols-2">
          <Checkbox name="pricesToVisitors" defaultChecked={s.visibility.pricesToVisitors} label={t("إظهار الأسعار المعتمدة للزائر", "Show approved prices to visitors")} />
          <Checkbox name="ratingsToVisitors" defaultChecked={s.visibility.ratingsToVisitors} label={t("إظهار التقييمات المنشورة للزائر", "Show published ratings to visitors")} />
          <Checkbox name="supplierCodeToVisitors" defaultChecked={s.visibility.supplierCodeToVisitors} label={t("إظهار رمز المورد للزائر", "Show supplier code to visitors")} />
          <Checkbox name="visitorMissingServiceForm" defaultChecked={s.visibility.visitorMissingServiceForm} label={t("السماح للزائر بطلب خدمة غير موجودة", "Allow visitors to request a missing service")} />
          <Checkbox name="visitorAi" defaultChecked={s.visibility.visitorAi} label={t("إتاحة المساعد الذكي للزائر", "Enable the AI assistant for visitors")} />
        </div>
      </Section>
      <Section title={t("المهل والحدود", "Deadlines & limits")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <TF name="supplierResponseHours" type="number" min="1" label={t("مهلة رد المورد (ساعة)", "Supplier response (hours)")} defaultValue={String(s.deadlines.supplierResponseHours)} dir="ltr" />
          <TF name="reviewObjectionDays" type="number" min="1" label={t("مهلة مراجعة المرحلة/الاعتراض (يوم)", "Stage review/objection (days)")} defaultValue={String(s.deadlines.reviewObjectionDays)} dir="ltr" />
          <TF name="ratingEditDays" type="number" min="1" label={t("مهلة تعديل التقييم (يوم)", "Rating edit window (days)")} defaultValue={String(s.deadlines.ratingEditDays)} dir="ltr" />
          <TF name="supplierReplyDays" type="number" min="1" label={t("مهلة رد المورد على التقييم (يوم)", "Supplier rating reply (days)")} defaultValue={String(s.deadlines.supplierReplyDays)} dir="ltr" />
          <TF name="caseNormal" type="number" min="1" label={t("بلاغ عادي (ساعة)", "Normal case (hours)")} defaultValue={String(s.deadlines.caseResponseHours.NORMAL)} dir="ltr" />
          <TF name="caseUrgent" type="number" min="1" label={t("بلاغ عاجل (ساعة)", "Urgent case (hours)")} defaultValue={String(s.deadlines.caseResponseHours.URGENT)} dir="ltr" />
          <TF name="caseSafety" type="number" min="1" label={t("بلاغ سلامة (ساعة)", "Safety case (hours)")} defaultValue={String(s.deadlines.caseResponseHours.SAFETY)} dir="ltr" />
          <TF name="bankSafetyHours" type="number" min="0" label={t("فترة أمان تغيير الحساب البنكي (ساعة)", "Bank change safety window (hours)")} defaultValue={String(s.deadlines.bankSafetyHours)} dir="ltr" />
          <TF name="documentAlertsDays" label={t("تنبيهات انتهاء الوثائق (أيام)", "Document expiry alerts (days)")} defaultValue={s.documentAlertsDays.join(", ")} dir="ltr" />
          <TF name="sensitiveThresholdAudience" type="number" min="1" label={t("حد الحضور للطلب الحساس", "Sensitive request audience threshold")} defaultValue={String(s.sensitiveThresholdAudience)} dir="ltr" />
          <TF name="maxMb" type="number" min="1" max="50" label={t("الحد الأقصى للمرفق (ميغابايت)", "Max attachment (MB)")} defaultValue={String(s.attachments.maxMb)} dir="ltr" />
        </div>
      </Section>
      <div className="sticky bottom-4 flex justify-end"><SubmitButton><Settings2 className="size-4" />{t("حفظ الإعدادات", "Save settings")}</SubmitButton></div>
    </ActionForm>
  );
}

async function Agreements({ l, t }: { l: "ar" | "en"; t: (a: string, e: string) => string }) {
  const all = await db.agreement.findMany({ orderBy: { publishedAt: "desc" }, include: { _count: { select: { acceptances: true } } } });
  return (
    <div className="space-y-6">
      <Notice tone="warning">{t("نصوص الاتفاقيات الحالية مسودات تشغيلية تحتاج مراجعة قانونية قبل الإطلاق. نشر نسخة جديدة «جوهرية» يطلب من مديري الجهات/الموردين قبولها من جديد.", "Current agreement texts are operational drafts that need legal review before launch. Publishing a “material” new version asks entity/supplier admins to re-accept.")}</Notice>
      <Section title={t("النسخ المنشورة", "Published versions")}>
        <Table head={[t("النوع", "Type"), t("النسخة", "Version"), t("العنوان", "Title"), t("النشر", "Published"), t("القبولات", "Acceptances"), t("البصمة", "Hash")]}>
          {all.map((a) => (
            <tr key={a.id}><Td>{a.type === "ENTITY" ? t("الجهات", "Entities") : t("الموردون", "Suppliers")} {a.isCurrent && <Badge tone="success">{t("حالية", "Current")}</Badge>}</Td>
              <Td dir="ltr">{a.version}</Td><Td>{l === "ar" ? a.titleAr : a.titleEn}</Td><Td>{fmtDate(a.publishedAt, l)}</Td><Td>{a._count.acceptances}</Td><Td dir="ltr" className="font-mono text-xs">{a.hash.slice(0, 12)}…</Td></tr>
          ))}
        </Table>
      </Section>
      <Section title={t("نشر نسخة جديدة", "Publish a new version")}>
        <ActionForm action={publishAgreement} className="space-y-4" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-3">
            <SF name="type" label={t("النوع", "Type")} required options={[{ value: "ENTITY", label: t("اتفاقية الجهات", "Entity agreement") }, { value: "SUPPLIER", label: t("اتفاقية الموردين", "Supplier agreement") }]} />
            <TF name="version" label={t("رقم النسخة", "Version")} required dir="ltr" placeholder="1.1" />
            <div className="self-end"><Checkbox name="material" defaultChecked label={t("تغيير جوهري يتطلب إعادة القبول", "Material change — requires re-acceptance")} /></div>
            <TF name="titleAr" label={t("العنوان (عربي)", "Title (Arabic)")} required /><TF name="titleEn" label={t("العنوان (إنجليزي)", "Title (English)")} required dir="ltr" />
            <TF name="changeNote" label={t("ملخص التغيير", "Change note")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="summaryAr" label={t("الملخص (عربي)", "Summary (Arabic)")} required multiline={3} /><TF name="summaryEn" label={t("الملخص (إنجليزي)", "Summary (English)")} required multiline={3} />
            <TF name="bodyAr" label={t("النص الكامل (عربي)", "Full text (Arabic)")} required multiline={10} /><TF name="bodyEn" label={t("النص الكامل (إنجليزي)", "Full text (English)")} required multiline={10} />
          </div>
          <SubmitButton><ScrollText className="size-4" />{t("نشر النسخة", "Publish version")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}

function LaunchValues({ s, t }: { s: Awaited<ReturnType<typeof getSettings>>; t: (a: string, e: string) => string }) {
  const g = launchGaps(s);
  const rows = [
    g.brand && t("الاسم التجاري: قيمة مؤقتة. غيّره أدناه ثم ألغِ «الاسم مؤقت».", "Brand name: temporary. Change it below, then untick “temporary”."),
    s.legalEntity.startsWith("[") && t("الكيان القانوني المرخص: لم يُحدد بعد (يظهر على الفواتير).", "Licensed legal entity: not set yet (shown on invoices)."),
    g.fee && t("رسم المنصة: قيمة مؤقتة. يُثبّت على كل طلب عند موافقته المبدئية، فالطلبات المعتمدة قبل التغيير تبقى على الرسم المؤقت.", "Platform fee: temporary. It is frozen on each request at initial approval, so requests approved before a change keep the temporary fee."),
    g.bank && t("حساب التحويل البنكي: غير مضبوط (PLATFORM_COLLECTION_IBAN وما يليه في متغيرات البيئة). تعرض الفواتير أن البيانات بانتظار الاعتماد.", "Collection bank account: not set (PLATFORM_COLLECTION_IBAN etc. in environment variables). Invoices say the details are pending."),
    g.otp && t("البريد (SMTP): غير مضبوط. رموز التحقق تظهر على الشاشة (ALLOW_OTP_ON_SCREEN)، وهذا غير آمن للتشغيل الفعلي.", "Email (SMTP): not set. Verification codes are shown on screen (ALLOW_OTP_ON_SCREEN), which isn't safe for real operation."),
    g.gateway && t("بوابة الدفع الإلكتروني: غير مفعلة؛ الدفع بالتحويل البنكي فقط.", "Online payment gateway: not enabled; bank transfer only."),
  ].filter(Boolean) as string[];
  if (!rows.length) return null;
  return (
    <Notice tone="warning" title={t("قيم مؤقتة يجب استبدالها قبل التشغيل الفعلي", "Temporary values to replace before real operation")}>
      <ul className="mt-1 list-disc space-y-1 ps-5">{rows.map((r) => <li key={r}>{r}</li>)}</ul>
    </Notice>
  );
}
