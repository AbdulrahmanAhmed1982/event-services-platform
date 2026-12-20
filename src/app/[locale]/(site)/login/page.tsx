import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ctx } from "@/lib/page";
import { AuthShell } from "@/components/site/auth-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, TF } from "@/components/ui";
import { login } from "@/server/auth-actions";

export const metadata: Metadata = { title: "Sign in · تسجيل الدخول", robots: { index: false } };

export default async function Login({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; reset?: string }> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  if (user) redirect(`/${l}/app`);
  return (
    <AuthShell image="gala-hall" title={t("تسجيل الدخول", "Sign in")} subtitle={t("للجهات والموردين وفريق المنصة. يُرسل رمز تحقق إلى بريدك بعد التحقق من كلمة المرور.", "For organisations, suppliers and platform staff. A verification code is emailed to you after your password is checked.")}
      quote={t("كل طلب مدقق، وكل مورد معتمد، وكل إجراء مسجّل.", "Every request audited, every supplier approved, every action recorded.")}>
      {sp.reset && <div className="mb-5"><Notice tone="success">{t("تم تغيير كلمة المرور وإنهاء الجلسات السابقة. سجّل الدخول بكلمة المرور الجديدة.", "Password changed and previous sessions ended. Sign in with your new password.")}</Notice></div>}
      <ActionForm action={login} className="space-y-4">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <TF name="orgCode" label={t("رمز الجهة أو المورد", "Organisation code")} placeholder="ENT-2026-00001 / SUP-2026-00001" hint={t("مطلوب بعد اعتماد جهتك أو منشأتك. اتركه فارغاً إن كان طلبك قيد المراجعة أو كنت من فريق المنصة.", "Required once your organisation is approved. Leave empty if your application is under review or you are platform staff.")} autoComplete="organization" dir="ltr" />
        <TF name="email" type="email" label={t("البريد الإلكتروني", "Email")} required autoComplete="username" dir="ltr" />
        <TF name="password" type="password" label={t("كلمة المرور", "Password")} required autoComplete="current-password" dir="ltr" />
        <SubmitButton className="w-full" pendingText={t("جارٍ التحقق…", "Checking…")}>{t("متابعة", "Continue")}</SubmitButton>
      </ActionForm>
      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm">
        <Link href={`/${l}/recover`} className="text-gold-700 hover:underline">{t("نسيت كلمة المرور؟", "Forgot your password?")}</Link>
        <Link href={`/${l}/register`} className="text-ink-700 hover:underline">{t("ليس لديك حساب؟ انضم", "No account? Join")}</Link>
      </div>
    </AuthShell>
  );
}
