import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Wallet, Printer } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { collectionAccount, gatewayConfigured } from "@/lib/payments";
import { INVOICE_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, Input, Notice, PageHeader, Section, Stat, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { submitPayment } from "@/server/finance-actions";

export default async function Payments({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ request?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "ENTITY" });
  const sp = await searchParams;
  const invoices = await db.invoice.findMany({
    where: { request: { entityId: user.entityId! }, ...(sp.request ? { requestId: sp.request } : {}) },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { request: true, payments: { orderBy: { createdAt: "desc" } } },
  });
  const sum = (s: string[]) => invoices.filter((v) => s.includes(v.status)).reduce((a, v) => a + Number(v.total), 0);
  const acct = collectionAccount();
  const canPay = can(user, "payment.approve");
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("المدفوعات والفواتير", "Payments & invoices")} description={t("تصبح فاتورة كل مرحلة مستحقة بعد اعتمادك للمرحلة. الدفعة محل الاعتراض تُحتجز حتى الحسم.", "Each stage's invoice becomes due after you approve the stage. A disputed payment is held until resolved.")} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t("مستحق الآن", "Due now")} value={fmtMoney(sum(["DUE"]), l)} icon={<Wallet className="size-5" />} />
        <Stat label={t("لم يستحق بعد", "Not yet due")} value={fmtMoney(sum(["PENDING"]), l)} />
        <Stat label={t("مدفوع", "Paid")} value={fmtMoney(sum(["PAID"]), l)} />
      </div>
      <div className="mt-6">
        {acct ? <Notice tone="neutral" title={t("بيانات التحويل البنكي للمنصة", "Platform bank transfer details")}><span dir="ltr">{acct.beneficiary} · {acct.bank} · {acct.iban}</span> — {t("اذكر رقم الفاتورة في مرجع التحويل.", "Quote the invoice number in the transfer reference.")}</Notice>
          : <Notice tone="warning">{t("لم يُضبط حساب التحصيل البنكي للمنصة بعد. تواصل مع المالية قبل التحويل.", "The platform's collection bank account isn't configured yet. Contact finance before transferring.")}</Notice>}
      </div>
      <Section className="mt-6">
        {invoices.length === 0 ? <EmptyState icon={<Wallet className="size-6" />} title={t("لا فواتير بعد", "No invoices yet")} description={t("تُنشأ الفواتير المرحلية عند الموافقة المبدئية على عرض.", "Stage invoices are created at initial approval of an offer.")} /> : (
          <Table head={[t("الفاتورة", "Invoice"), t("الطلب", "Request"), t("البند", "Item"), t("القيمة", "Amount"), t("رسم + ضريبة", "Fee + VAT"), t("الإجمالي", "Total"), t("الحالة", "Status"), ""]}>
            {invoices.map((v) => {
              const pending = v.payments.find((p) => p.status === "PENDING");
              return (
                <tr key={v.id} className="align-top">
                  <Td dir="ltr" className="font-medium">{v.number}</Td>
                  <Td><Link href={`/${l}/app/requests/${v.requestId}`} className="hover:text-gold-600" dir="ltr">{v.request.number}</Link></Td>
                  <Td>{v.label}{v.dueAt && v.status === "DUE" && <div className="text-xs text-muted">{t("الاستحقاق: ", "Due: ")}{fmtDate(v.dueAt, l)}</div>}</Td>
                  <Td>{fmtMoney(v.amount, l)}</Td><Td>{fmtMoney(Number(v.fee) + Number(v.vat), l)}</Td><Td className="font-semibold">{fmtMoney(v.total, l)}</Td>
                  <Td><StatusBadge status={v.status} map={INVOICE_STATUS} l={l} />{pending && <div className="mt-1 text-xs text-info">{t("دفع بانتظار التأكيد", "Payment awaiting confirmation")}</div>}{v.payments.find((p) => p.status === "FAILED") && !pending && v.status === "DUE" && <div className="mt-1 text-xs text-danger">{t("لم يُطابق دفع سابق", "A previous payment was not matched")}</div>}</Td>
                  <Td className="min-w-64">
                    <Link href={`/${l}/app/invoices/${v.id}`} className="mb-2 inline-flex items-center gap-1 text-xs text-gold-700 underline"><Printer className="size-3" />{t("عرض/طباعة", "View/print")}</Link>
                    {v.status === "DUE" && !pending && canPay && (
                      <ActionForm action={submitPayment} className="flex gap-2">
                        <input type="hidden" name="invoiceId" value={v.id} /><input type="hidden" name="key" value={randomUUID()} /><input type="hidden" name="method" value="BANK_TRANSFER" />
                        <Input name="reference" placeholder={t("مرجع التحويل", "Transfer ref.")} className="py-1.5 text-xs" dir="ltr" />
                        <SubmitButton size="sm" variant="ink">{t("تسجيل الدفع", "Record payment")}</SubmitButton>
                      </ActionForm>
                    )}
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
        {!gatewayConfigured() && <p className="mt-4 text-xs text-muted">{t("الدفع الإلكتروني بالبطاقة غير مفعل حالياً (قرار مزود البوابة معلق). المتاح: التحويل البنكي مع تأكيد المالية.", "Online card payment is not enabled (gateway provider decision pending). Available: bank transfer with finance confirmation.")}</p>}
      </Section>
    </div>
  );
}
