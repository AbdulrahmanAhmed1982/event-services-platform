import { ShieldCheck, ShieldAlert } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { verifyAuditChain } from "@/lib/audit";
import { fmtDate } from "@/lib/format";
import { Input, Notice, PageHeader, Section, Table, Td, btnClass } from "@/components/ui";
import { Pager } from "@/components/app/bits";

const SIZE = 50;
export default async function AuditLogPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ action?: string; target?: string; page?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.auditLog" });
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = { ...(sp.action ? { action: { contains: sp.action } } : {}), ...(sp.target ? { targetId: sp.target } : {}) };
  const [rows, total, chain] = await Promise.all([db.auditLog.findMany({ where, orderBy: { seq: "desc" }, skip: (page - 1) * SIZE, take: SIZE }), db.auditLog.count({ where }), verifyAuditChain(100000)]);
  const actors = await db.user.findMany({ where: { id: { in: rows.map((r) => r.actorId).filter(Boolean) as string[] } }, select: { id: true, email: true } });
  const who = (id: string | null) => (id ? actors.find((a) => a.id === id)?.email ?? id : t("النظام", "System"));
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("سجل التدقيق", "Audit log")} description={t("سجل إلحاقي فقط ومتسلسل بالبصمات؛ أي تعديل أو حذف لسجل سابق يكسر السلسلة ويظهر هنا.", "Append-only and hash-chained; any edit or deletion of an earlier entry breaks the chain and shows here.")} />
      {chain.ok ? <Notice tone="success" icon={<ShieldCheck className="size-5" />}>{t(`السلسلة سليمة — تم التحقق من ${chain.checked} سجل.`, `Chain intact — ${chain.checked} entries verified.`)}</Notice>
        : <Notice tone="danger" icon={<ShieldAlert className="size-5" />}>{t(`السلسلة مكسورة عند السجل رقم ${chain.brokenAt}.`, `Chain broken at entry #${chain.brokenAt}.`)}</Notice>}
      <form className="flex flex-wrap gap-2"><Input name="action" defaultValue={sp.action} placeholder={t("الإجراء (مثل supplier.)", "Action (e.g. supplier.)")} className="max-w-xs" dir="ltr" /><Input name="target" defaultValue={sp.target} placeholder={t("معرّف الهدف", "Target id")} className="max-w-xs" dir="ltr" /><button className={btnClass("outline", "md")}>{t("تصفية", "Filter")}</button></form>
      <Section>
        <Table head={["#", t("الوقت", "Time"), t("المنفذ", "Actor"), t("الإجراء", "Action"), t("الهدف", "Target"), t("التفاصيل", "Details"), t("البصمة", "Hash")]}>
          {rows.map((r) => (
            <tr key={r.id}><Td>{r.seq}</Td><Td className="whitespace-nowrap text-xs">{fmtDate(r.createdAt, l, true)}</Td><Td dir="ltr" className="text-xs">{who(r.actorId)}{r.orgRef && <div>{r.orgRef}</div>}</Td>
              <Td dir="ltr" className="font-mono text-xs">{r.action}</Td><Td dir="ltr" className="text-xs">{r.targetType}<div className="text-muted">{r.targetId}</div></Td>
              <Td dir="ltr" className="max-w-xs truncate font-mono text-[0.7rem] text-muted" title={JSON.stringify(r.meta)}>{r.meta ? JSON.stringify(r.meta).slice(0, 120) : ""}</Td><Td dir="ltr" className="font-mono text-[0.7rem]">{r.hash.slice(0, 10)}</Td></tr>
          ))}
        </Table>
        <Pager page={page} total={total} size={SIZE} base={`/${l}/app/admin/audit-log?${new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), ...(sp.target ? { target: sp.target } : {}) })}`} l={l} />
      </Section>
    </div>
  );
}
