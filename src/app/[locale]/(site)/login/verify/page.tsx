import { redirect } from "next/navigation";
import { ctx } from "@/lib/page";
import { getPending } from "@/lib/otp";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, TF } from "@/components/ui";
import { resendOtp, verifyLogin } from "@/server/auth-actions";

export default async function Verify({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { l, t } = await ctx(params);
  const sp = await searchParams;
  const p = await getPending("LOGIN");
  if (!p) redirect(`/${l}/login`);
  return (
    <AuthShell image="table-setting" title={t("رمز التحقق", "Verification code")} subtitle={t("أدخل الرمز المكون من 6 أرقام المرسل إلى بريدك. صالح لمدة 10 دقائق.", "Enter the 6-digit code sent to your email. It is valid for 10 minutes.")}>
      {p.devCode && (
        <div className="mb-5"><Notice tone="warning" title={t("وضع التطوير — البريد غير مُعد", "Development mode — email not configured")}>
          {t("لم يُضبط خادم البريد (SMTP)، لذلك يظهر الرمز هنا للاختبار فقط: ", "No SMTP server is configured, so the code is shown here for testing only: ")}<b dir="ltr" className="font-mono text-base tracking-widest">{p.devCode}</b>
        </Notice></div>
      )}
      <ActionForm action={verifyLogin} className="space-y-4">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <TF name="code" label={t("الرمز", "Code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required dir="ltr" className="[&_input]:text-center [&_input]:font-mono [&_input]:text-2xl [&_input]:tracking-[0.5em]" />
        <SubmitButton className="w-full">{t("دخول", "Sign in")}</SubmitButton>
      </ActionForm>
      <ActionForm action={resendOtp} className="mt-4"><SubmitButton variant="ghost" size="sm">{t("إعادة إرسال الرمز", "Resend code")}</SubmitButton></ActionForm>
    </AuthShell>
  );
}
