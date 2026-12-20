import { redirect } from "next/navigation";
import { ctx } from "@/lib/page";
import { getPending } from "@/lib/otp";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, TF } from "@/components/ui";
import { finishRecovery } from "@/server/auth-actions";

export default async function RecoverVerify({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t } = await ctx(params);
  const p = await getPending("RECOVERY");
  if (!p) redirect(`/${l}/recover`);
  return (
    <AuthShell image="microphone" title={t("تعيين كلمة مرور جديدة", "Set a new password")} subtitle={t("إن كان البريد مسجلاً فقد أرسلنا رمزاً إليه.", "If the email is registered, we sent a code to it.")}>
      {p.devCode && <div className="mb-5"><Notice tone="warning" title={t("وضع التطوير", "Development mode")}>{t("الرمز: ", "Code: ")}<b dir="ltr" className="font-mono tracking-widest">{p.devCode}</b></Notice></div>}
      <ActionForm action={finishRecovery} className="space-y-4">
        <TF name="code" label={t("الرمز", "Code")} inputMode="numeric" maxLength={6} required dir="ltr" />
        <TF name="password" type="password" label={t("كلمة المرور الجديدة", "New password")} hint={t("10 أحرف على الأقل تتضمن حرفاً ورقماً.", "At least 10 characters with a letter and a number.")} required autoComplete="new-password" dir="ltr" />
        <TF name="confirm" type="password" label={t("تأكيد كلمة المرور", "Confirm password")} required autoComplete="new-password" dir="ltr" />
        <SubmitButton className="w-full">{t("حفظ ودخول", "Save")}</SubmitButton>
      </ActionForm>
    </AuthShell>
  );
}
