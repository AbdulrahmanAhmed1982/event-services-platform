import { ShieldCheck } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { BANK_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Field, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { requestBankOtp, saveBankAccount } from "@/server/portal-actions";

export default async function Bank({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.bank" });
  const [accts, sup] = await Promise.all([db.supplierBankAccount.findMany({ where: { supplierId: user.supplierId! }, orderBy: { createdAt: "desc" } }), db.supplier.findUnique({ where: { id: user.supplierId! }, select: { legalName: true } })]);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("الحساب البنكي", "Bank account")} description={t("يجب أن يكون الحساب باسم المنشأة القانوني. يُحفظ الآيبان مشفراً ولا يظهر منه إلا آخر 4 أرقام. أي تغيير يتطلب رمز تحقق ومراجعة المالية وفترة أمان قبل استخدامه.", "The account must be in the company's legal name. The IBAN is stored encrypted and only its last 4 digits are shown. Any change needs a verification code, finance review and a safety window before use.")} />
      <Section>
        <Table head={[t("البنك", "Bank"), t("الحساب", "Account"), t("المستفيد", "Beneficiary"), t("الحالة", "Status"), t("يُستخدم من", "Usable from")]} empty={t("لا حساب مسجل؛ لا يمكن صرف المستحقات قبل تسجيله واعتماده.", "No account yet; payouts can't be made until one is registered and approved.")}>
          {accts.map((a) => <tr key={a.id}><Td>{a.bankName}</Td><Td dir="ltr">****{a.ibanLast4}</Td><Td>{a.beneficiary}</Td><Td><StatusBadge status={a.status} map={BANK_STATUS} l={l} />{a.reviewNote && <div className="text-xs text-muted">{a.reviewNote}</div>}</Td><Td>{fmtDate(a.activeFrom, l, true)}</Td></tr>)}
        </Table>
      </Section>
      <Section title={t("تسجيل/تغيير الحساب", "Register / change account")}>
        <Notice tone="neutral" icon={<ShieldCheck className="size-5" />}>{t("الخطوة 1: اطلب رمز التحقق. الخطوة 2: أدخل البيانات والرمز وارفع إثبات الحساب (شهادة بنكية).", "Step 1: request a verification code. Step 2: enter the details and the code, and upload proof (bank letter).")}</Notice>
        <ActionForm action={requestBankOtp} className="my-4"><SubmitButton variant="outline" size="sm">{t("أرسل رمز التحقق", "Send verification code")}</SubmitButton></ActionForm>
        <ActionForm action={saveBankAccount} className="space-y-4" resetOnSuccess encType="multipart/form-data">
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="iban" label={t("الآيبان (AE…)", "IBAN (AE…)")} required dir="ltr" placeholder="AE07 0331 2345 6789 0123 456" autoComplete="off" />
            <TF name="beneficiary" label={t("اسم المستفيد", "Beneficiary name")} required defaultValue={sup?.legalName} />
            <TF name="bankName" label={t("اسم البنك", "Bank name")} required /><TF name="swift" label="SWIFT" dir="ltr" />
          </div>
          <Field label={t("إثبات الحساب", "Account proof")} required><input type="file" name="proof" accept=".pdf,image/*" required className="text-sm" /></Field>
          <TF name="code" label={t("رمز التحقق (6 أرقام)", "Verification code (6 digits)")} required inputMode="numeric" maxLength={6} dir="ltr" className="max-w-48" autoComplete="one-time-code" />
          <Checkbox name="confirm" label={t("أؤكد أن الحساب باسم المنشأة القانوني", "I confirm the account is in the company's legal name")} />
          <SubmitButton>{t("إرسال للتحقق", "Submit for verification")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
