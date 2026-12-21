import Link from "next/link";
import { FileText, Wallet } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { BANK_STATUS, INVOICE_STATUS, PAYOUT_STATUS, statusLabel } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, EmptyState, Input, Notice, PageHeader, Section, Stat, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { confirmPayment, updatePayout } from "@/server/finance-actions";
import { decideBankAccount } from "@/server/admin-actions";

const TABS = ["payments", "payouts", "bank", "invoices", "objections"] as const;
export default async function Finance({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string; request?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.finance" });
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "payments";
  const rq = sp.request ? { requestId: sp.request } : {};
  const base = `/${l}/app/admin/finance`;
  const [pendingPayments, payoutsDue, bankPending, openObjections, paidSum, feeSum] = await Promise.all([
    db.payment.count({ where: { status: "PENDING" } }), db.payout.count({ where: { status: { in: ["DUE", "PENDING_VERIFICATION", "HELD"] } } }),
    db.supplierBankAccount.count({ where: { status: "PENDING" } }), db.objection.count({ where: { status: "OPEN" } }),
    db.invoice.aggregate({ where: { status: "PAID" }, _sum: { total: true } }), db.payout.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { fee: true } }),
  ]);
  const q = sp.request ? `&request=${sp.request}` : "";
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("المالية والمطابقة", "Finance & reconciliation")} description={t("تأكيد التحويلات الواردة، صرف مستحقات الموردين، التحقق من الحسابات البنكية، ومتابعة الاحتجاز.", "Confirm incoming transfers, pay suppliers, verify bank accounts and track holds.")} />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label={t("مدفوعات بانتظار التأكيد", "Payments to confirm")} value={pendingPayments} icon={<Wallet className="size-5" />} />
        <Stat label={t("مستحقات موردين مفتوحة", "Open supplier payouts")} value={payoutsDue} />
        <Stat label={t("المحصّل (مدفوع)", "Collected (paid)")} value={fmtMoney(Number(paidSum._sum.total ?? 0), l)} />
        <Stat label={t("رسوم المنصة المسجلة", "Platform fees recorded")} value={fmtMoney(Number(feeSum._sum.fee ?? 0), l)} />
      </div>
      {sp.request && <Notice tone="neutral">{t("مصفّى على طلب واحد. ", "Filtered to one request. ")}<Link href={`${base}?tab=${tab}`} className="underline">{t("إزالة التصفية", "Clear filter")}</Link></Notice>}
      <Tabs active={tab} items={[
        { key: "payments", href: `${base}?tab=payments${q}`, label: t("المدفوعات الواردة", "Incoming payments"), count: pendingPayments },
        { key: "payouts", href: `${base}?tab=payouts${q}`, label: t("مستحقات الموردين", "Supplier payouts"), count: payoutsDue },
        { key: "bank", href: `${base}?tab=bank`, label: t("الحسابات البنكية", "Bank accounts"), count: bankPending },
        { key: "invoices", href: `${base}?tab=invoices${q}`, label: t("الفواتير", "Invoices") },
        { key: "objections", href: `${base}?tab=objections${q}`, label: t("الاعتراضات والاحتجاز", "Objections & holds"), count: openObjections },
      ]} />

      {tab === "payments" && <Payments l={l} t={t} rq={rq} />}
      {tab === "payouts" && <Payouts l={l} t={t} rq={rq} />}
      {tab === "bank" && <Banks l={l} t={t} />}
      {tab === "invoices" && <Invoices l={l} t={t} rq={rq} />}
      {tab === "objections" && <Objections l={l} t={t} rq={rq} />}
    </div>
  );
}
type P = { l: "ar" | "en"; t: (a: string, e: string) => string; rq?: { requestId?: string } };
const reqLink = (l: string, r: { id: string; number: string | null }) => <Link href={`/${l}/app/requests/${r.id}`} className="hover:text-gold-600" dir="ltr">{r.number}</Link>;

async function Payments({ l, t, rq }: P) {
  const rows = await db.payment.findMany({ where: { ...rq }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, include: { invoice: true, request: { select: { id: true, number: true, entity: { select: { legalName: true } } } } } });
  if (!rows.length) return <Section><EmptyState icon={<Wallet className="size-6" />} title={t("لا مدفوعات", "No payments")} /></Section>;
  return (
    <Section subtitle={t("طابق مرجع التحويل مع كشف الحساب البنكي قبل التأكيد. التأكيد يجعل الفاتورة مدفوعة وينشئ مستحق المورد.", "Match the transfer reference against the bank statement before confirming. Confirming marks the invoice paid and creates the supplier payout.")}>
      <Table head={[t("الفاتورة", "Invoice"), t("الطلب / الجهة", "Request / entity"), t("المبلغ", "Amount"), t("الطريقة / المرجع", "Method / ref."), t("التاريخ", "Date"), t("الحالة", "Status"), ""]}>
        {rows.map((p) => (
          <tr key={p.id}>
            <Td dir="ltr"><Link href={`/${l}/app/invoices/${p.invoiceId}`} className="hover:text-gold-600">{p.invoice.number}</Link></Td>
            <Td>{reqLink(l, p.request)}<div className="text-xs text-muted">{p.request.entity.legalName}</div></Td>
            <Td className="font-semibold">{fmtMoney(p.amount, l)}</Td>
            <Td>{p.method === "BANK_TRANSFER" ? t("تحويل بنكي", "Bank transfer") : t("بوابة", "Gateway")}<div className="text-xs" dir="ltr">{p.reference ?? p.gatewayRef ?? "—"}</div></Td>
            <Td>{fmtDate(p.createdAt, l, true)}</Td>
            <Td>{statusLabel(p.status, l)}</Td>
            <Td className="min-w-60">{p.status === "PENDING" && (
              <ActionForm action={confirmPayment} className="space-y-2">
                <input type="hidden" name="paymentId" value={p.id} />
                <Input name="note" placeholder={t("ملاحظة (مطلوبة للرفض)", "Note (required to reject)")} className="py-1.5 text-xs" />
                <div className="flex gap-2"><SubmitButton name="decision" value="CONFIRM" size="sm">{t("تأكيد الاستلام", "Confirm receipt")}</SubmitButton><SubmitButton name="decision" value="REJECT" size="sm" variant="ghost">{t("لم يُطابق", "Not matched")}</SubmitButton></div>
              </ActionForm>
            )}</Td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}

async function Payouts({ l, t, rq }: P) {
  const rows = await db.payout.findMany({ where: { ...rq }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, include: { supplier: { select: { id: true, legalName: true, tradeName: true, bankAccounts: { where: { status: "ACTIVE" }, select: { bankName: true, ibanLast4: true, activeFrom: true } } } }, request: { select: { id: true, number: true } } } });
  if (!rows.length) return <Section><EmptyState icon={<Wallet className="size-6" />} title={t("لا مستحقات", "No payouts")} /></Section>;
  return (
    <Section subtitle={t("لا يُحوَّل مستحق قبل تفعيل حساب المورد وانقضاء فترة الأمان، ولا أثناء اعتراض مفتوح.", "No payout is transferred before the supplier account is active and past its safety window, nor during an open objection.")}>
      <Table head={[t("المورد", "Supplier"), t("الطلب", "Request"), t("الإجمالي", "Gross"), t("الرسم", "Fee"), t("الصافي", "Net"), t("الحساب", "Account"), t("الحالة", "Status"), ""]}>
        {rows.map((p) => {
          const acct = p.supplier.bankAccounts[0];
          return (
            <tr key={p.id}>
              <Td><Link href={`/${l}/app/admin/suppliers/${p.supplier.id}`} className="hover:text-gold-600">{p.supplier.tradeName ?? p.supplier.legalName}</Link></Td>
              <Td>{reqLink(l, p.request)}</Td><Td>{fmtMoney(p.gross, l)}</Td><Td>{fmtMoney(p.fee, l)}</Td><Td className="font-semibold">{fmtMoney(p.net, l)}</Td>
              <Td dir="ltr" className="text-xs">{acct ? `${acct.bankName} ****${acct.ibanLast4}` : <span className="text-danger">{t("لا حساب مفعل", "No active account")}</span>}{acct?.activeFrom && acct.activeFrom > new Date() && <div className="text-warning">{t("فترة أمان حتى ", "Safety window until ")}{fmtDate(acct.activeFrom, l, true)}</div>}</Td>
              <Td><StatusBadge status={p.status} map={PAYOUT_STATUS} l={l} />{p.holdReason && <div className="text-xs text-muted">{p.holdReason}</div>}{p.transferRef && <div className="text-xs" dir="ltr">{p.transferRef}</div>}</Td>
              <Td className="min-w-60">{p.status !== "TRANSFERRED" && p.status !== "CANCELLED" && (
                <ActionForm action={updatePayout} className="space-y-2">
                  <input type="hidden" name="payoutId" value={p.id} />
                  {p.status === "DUE" && <Input name="reference" placeholder={t("مرجع التحويل", "Transfer reference")} className="py-1.5 text-xs" dir="ltr" />}
                  {p.status !== "HELD" && <Input name="reason" placeholder={t("سبب الاحتجاز", "Hold reason")} className="py-1.5 text-xs" />}
                  <div className="flex flex-wrap gap-2">
                    {p.status === "PENDING_VERIFICATION" && <SubmitButton name="decision" value="VERIFY" size="sm" variant="outline">{t("تحقق", "Verify")}</SubmitButton>}
                    {p.status === "DUE" && <SubmitButton name="decision" value="TRANSFER" size="sm">{t("تسجيل التحويل", "Record transfer")}</SubmitButton>}
                    {p.status === "HELD" ? <SubmitButton name="decision" value="RELEASE" size="sm" variant="outline">{t("فك الاحتجاز", "Release")}</SubmitButton> : <SubmitButton name="decision" value="HOLD" size="sm" variant="ghost">{t("احتجاز", "Hold")}</SubmitButton>}
                  </div>
                </ActionForm>
              )}</Td>
            </tr>
          );
        })}
      </Table>
    </Section>
  );
}

async function Banks({ l, t }: P) {
  const rows = await db.supplierBankAccount.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, include: { supplier: { select: { id: true, legalName: true, tradeName: true } } } });
  if (!rows.length) return <Section><EmptyState title={t("لا حسابات", "No accounts")} /></Section>;
  return (
    <Section subtitle={t("يُعرض آخر 4 أرقام فقط؛ الآيبان الكامل مشفر. تحقق من مستند الإثبات وتطابق اسم المستفيد مع الاسم القانوني.", "Only the last 4 digits are shown; the full IBAN is encrypted. Check the proof document and that the beneficiary matches the legal name.")}>
      <Table head={[t("المورد (الاسم القانوني)", "Supplier (legal name)"), t("المستفيد", "Beneficiary"), t("البنك / الحساب", "Bank / account"), t("الإثبات", "Proof"), t("الحالة", "Status"), ""]}>
        {rows.map((b) => (
          <tr key={b.id}>
            <Td><Link href={`/${l}/app/admin/suppliers/${b.supplier.id}`} className="hover:text-gold-600">{b.supplier.legalName}</Link></Td>
            <Td>{b.beneficiary}</Td><Td dir="ltr" className="text-xs">{b.bankName} · ****{b.ibanLast4}{b.swift ? ` · ${b.swift}` : ""}</Td>
            <Td>{b.proofFileId ? <a href={`/api/files/${b.proofFileId}`} target="_blank" className="inline-flex items-center gap-1 text-gold-700 underline"><FileText className="size-3.5" />{t("فتح", "Open")}</a> : "—"}</Td>
            <Td><StatusBadge status={b.status} map={BANK_STATUS} l={l} />{b.activeFrom && <div className="text-xs text-muted">{t("يُستخدم من ", "Usable from ")}{fmtDate(b.activeFrom, l, true)}</div>}{b.reviewNote && <div className="text-xs text-muted">{b.reviewNote}</div>}</Td>
            <Td className="min-w-64">{["PENDING", "INCOMPLETE", "ACTIVE"].includes(b.status) && (
              <ActionForm action={decideBankAccount} className="space-y-2">
                <input type="hidden" name="accountId" value={b.id} />
                {b.status !== "ACTIVE" && <Checkbox name="nameMatches" label={t("اسم المستفيد مطابق للاسم القانوني", "Beneficiary matches legal name")} />}
                <Input name="note" placeholder={t("ملاحظة / السبب", "Note / reason")} className="py-1.5 text-xs" />
                <div className="flex flex-wrap gap-2">
                  {b.status !== "ACTIVE" && <SubmitButton name="decision" value="ACTIVE" size="sm">{t("تفعيل", "Activate")}</SubmitButton>}
                  {b.status === "PENDING" && <SubmitButton name="decision" value="INCOMPLETE" size="sm" variant="outline">{t("ناقص", "Incomplete")}</SubmitButton>}
                  {b.status === "ACTIVE" ? <SubmitButton name="decision" value="SUSPENDED" size="sm" variant="ghost">{t("إيقاف", "Suspend")}</SubmitButton> : <SubmitButton name="decision" value="REJECTED" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton>}
                </div>
              </ActionForm>
            )}</Td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}

async function Invoices({ l, t, rq }: P) {
  const rows = await db.invoice.findMany({ where: { ...rq }, orderBy: { createdAt: "desc" }, take: 200, include: { request: { select: { id: true, number: true } } } });
  return (
    <Section>
      <Table head={[t("الفاتورة", "Invoice"), t("الطلب", "Request"), t("البند", "Item"), t("القيمة", "Amount"), t("الرسم", "Fee"), t("الضريبة", "VAT"), t("الإجمالي", "Total"), t("الحالة", "Status")]} empty={t("لا فواتير", "No invoices")}>
        {rows.map((v) => <tr key={v.id}><Td dir="ltr"><Link href={`/${l}/app/invoices/${v.id}`} className="hover:text-gold-600">{v.number}</Link></Td><Td>{reqLink(l, v.request)}</Td><Td>{v.label}</Td><Td>{fmtMoney(v.amount, l)}</Td><Td>{fmtMoney(v.fee, l)}</Td><Td>{fmtMoney(v.vat, l)}</Td><Td className="font-semibold">{fmtMoney(v.total, l)}</Td><Td><StatusBadge status={v.status} map={INVOICE_STATUS} l={l} /></Td></tr>)}
      </Table>
    </Section>
  );
}

async function Objections({ l, t, rq }: P) {
  const rows = await db.objection.findMany({ where: { ...rq }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, include: { request: { select: { id: true, number: true, eventName: true } } } });
  return (
    <Section subtitle={t("يحسم المالك الاعتراض من صفحة الطلب (صرف، إعادة تنفيذ، أو استرداد). الدفعة المتعلقة تبقى محتجزة حتى الحسم.", "The owner resolves objections on the request page (release, redo or refund). The related payment stays held until then.")}>
      <Table head={[t("الطلب", "Request"), t("السبب", "Reason"), t("المحتجز", "Held"), t("التاريخ", "Date"), t("الحالة", "Status"), t("الحسم", "Resolution")]} empty={t("لا اعتراضات", "No objections")}>
        {rows.map((o) => <tr key={o.id}><Td>{reqLink(l, o.request)}<div className="text-xs text-muted">{o.request.eventName}</div></Td><Td className="max-w-xs">{o.reason}</Td><Td>{o.heldAmount ? fmtMoney(o.heldAmount, l) : "—"}</Td><Td>{fmtDate(o.createdAt, l)}</Td><Td>{o.status === "OPEN" ? <span className="text-danger">{t("مفتوح", "Open")}</span> : o.status}</Td><Td className="text-xs">{o.resolution ?? "—"}</Td></tr>)}
      </Table>
    </Section>
  );
}
