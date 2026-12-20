import Link from "next/link";
import { Wallet } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { PAYOUT_STATUS } from "@/lib/constants";
import { EmptyState, Notice, PageHeader, Section, Stat, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function SupplierFinance({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER", perm: "supplier.finance" });
  const [rows, active] = await Promise.all([
    db.payout.findMany({ where: { supplierId: user.supplierId! }, orderBy: { createdAt: "desc" }, include: { request: { select: { id: true, number: true } } } }),
    db.supplierBankAccount.findFirst({ where: { supplierId: user.supplierId!, status: "ACTIVE" } }),
  ]);
  const sum = (s: string[]) => rows.filter((p) => s.includes(p.status)).reduce((a, p) => a + Number(p.net), 0);
  return (
    <div className="max-w-5xl">
      <PageHeader title={t("المستحقات", "Payouts")} description={t("يُستحق صافي كل مرحلة بعد اعتماد الجهة لها واستلام المنصة الدفعة. الصافي بعد خصم رسم المنصة إن كان يُخصم من المورد.", "Each stage's net becomes due after the entity approves it and the platform receives payment. Net is after the platform fee when it's deducted from the supplier.")} />
      {!active && <Notice tone="warning">{t("لا حساب بنكي مفعل؛ ستبقى المستحقات قيد التحقق حتى تسجيله واعتماده.", "No active bank account; payouts stay pending until one is registered and approved.")} <Link href={`/${l}/app/bank`} className="underline">{t("تسجيل الحساب", "Register account")}</Link></Notice>}
      <div className="my-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t("مستحق للتحويل", "Due for transfer")} value={fmtMoney(sum(["DUE"]), l)} icon={<Wallet className="size-5" />} />
        <Stat label={t("قيد التحقق/محتجز", "Pending / held")} value={fmtMoney(sum(["PENDING_VERIFICATION", "HELD"]), l)} />
        <Stat label={t("محوّل", "Transferred")} value={fmtMoney(sum(["TRANSFERRED"]), l)} />
      </div>
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Wallet className="size-6" />} title={t("لا مستحقات بعد", "No payouts yet")} /> : (
          <Table head={[t("الطلب", "Request"), t("الإجمالي", "Gross"), t("رسم المنصة", "Platform fee"), t("الصافي", "Net"), t("الحالة", "Status"), t("التحويل", "Transfer")]}>
            {rows.map((p) => <tr key={p.id}><Td><Link href={`/${l}/app/requests/${p.request.id}`} dir="ltr" className="hover:text-gold-600">{p.request.number}</Link></Td><Td>{fmtMoney(p.gross, l)}</Td><Td>{fmtMoney(p.fee, l)}</Td><Td className="font-semibold">{fmtMoney(p.net, l)}</Td><Td><StatusBadge status={p.status} map={PAYOUT_STATUS} l={l} />{p.holdReason && <div className="text-xs text-muted">{p.holdReason}</div>}</Td><Td className="text-xs">{p.transferredAt ? <>{fmtDate(p.transferredAt, l)}<div dir="ltr">{p.transferRef}</div></> : "—"}</Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
