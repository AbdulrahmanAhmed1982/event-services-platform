import { ctx } from "@/lib/page";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { TF } from "@/components/ui";
import { startRecovery } from "@/server/auth-actions";

export default async function Recover({ params }: { params: Promise<{ locale: string }> }) {
  const { t } = await ctx(params);
  return (
    <AuthShell image="microphone" title={t("استعادة الوصول", "Recover access")} subtitle={t("أدخل بريدك المسجل. إن وُجد حساب نشط سنرسل رمز تحقق لتعيين كلمة مرور جديدة، وتُنهى كل الجلسات المفتوحة.", "Enter your registered email. If an active account exists we'll send a code to set a new password, and all open sessions will be ended.")}>
      <ActionForm action={startRecovery} className="space-y-4">
        <TF name="email" type="email" label={t("البريد الإلكتروني", "Email")} required dir="ltr" />
        <SubmitButton className="w-full">{t("إرسال الرمز", "Send code")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
