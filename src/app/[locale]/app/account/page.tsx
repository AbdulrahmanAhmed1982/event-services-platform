import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckGroup, PageHeader, Section, SF, TF } from "@/components/ui";
import { changePassword, savePreferences } from "@/server/portal-actions";

export default async function Account({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params);
  const u = await db.user.findUnique({ where: { id: user.id }, include: { notificationPrefs: true } });
  const optional = [
    { value: "missing.status", label: t("تحديثات طلبات الخدمات غير الموجودة", "Missing-service updates") },
    { value: "savedSearch.match", label: t("تنبيهات البحث المحفوظ", "Saved-search alerts") },
    { value: "tender.open", label: t("مناقصات جديدة", "New tenders") },
    { value: "rating.published", label: t("نشر التقييمات", "Published ratings") },
  ];
  const optedOut = u!.notificationPrefs.filter((p) => !p.email).map((p) => p.type);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("حسابي", "My account")} description={<span dir="ltr">{u!.email}</span>} />
      <Section title={t("التفضيلات", "Preferences")}>
        <ActionForm action={savePreferences} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SF name="locale" label={t("لغة الإشعارات والبريد", "Notification & email language")} defaultValue={u!.locale} options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]} />
            <TF name="phone" label={t("الهاتف", "Phone")} defaultValue={u!.phone ?? ""} dir="ltr" />
          </div>
          <CheckGroup name="optOut" label={t("أوقف البريد لهذه الإشعارات الاختيارية (تبقى داخل المنصة؛ الإشعارات الأساسية لا تُوقف)", "Stop email for these optional notifications (they stay in-app; essential notices can't be switched off)")} options={optional} defaults={optedOut} />
          <SubmitButton>{t("حفظ", "Save")}</SubmitButton>
        </ActionForm>
      </Section>
      <Section title={t("تغيير كلمة المرور", "Change password")}>
        <ActionForm action={changePassword} className="space-y-4" resetOnSuccess>
          <TF name="current" type="password" label={t("الحالية", "Current")} required autoComplete="current-password" />
          <div className="grid gap-4 sm:grid-cols-2"><TF name="password" type="password" label={t("الجديدة (10 أحرف على الأقل بأحرف وأرقام)", "New (10+ chars with letters and digits)")} required autoComplete="new-password" /><TF name="confirm" type="password" label={t("تأكيد", "Confirm")} required autoComplete="new-password" /></div>
          <SubmitButton>{t("تغيير", "Change")}</SubmitButton>
        </ActionForm>
      </Section>
      <p className="text-xs text-muted">{l === "ar" ? "لتصحيح بياناتك الشخصية أو حذفها تواصل مع خدمة المتعاملين." : "To correct or delete your personal data, contact customer care."}</p>
    </div>
  );
}
