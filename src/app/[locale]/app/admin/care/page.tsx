import Link from "next/link";
import { Headset } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { CASE_CATEGORY, CASE_KIND, CASE_PRIORITY, CASE_STATUS } from "@/lib/constants";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Care({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string; mine?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.care" });
  const sp = await searchParams;
  const status = sp.status && sp.status in CASE_STATUS ? sp.status : undefined;
  const where = { ...(status ? { status } : { status: { not: "RESOLVED" } }), ...(sp.mine ? { assignedToId: user.id } : {}) };
  const [rows, counts] = await Promise.all([
    db.customerCase.findMany({ where, orderBy: [{ dueAt: "asc" }], take: 200, include: { entity: { select: { legalName: true } } } }),
    db.customerCase.groupBy({ by: ["status"], _count: true }),
  ]);
  const staff = await db.user.findMany({ where: { id: { in: rows.map((r) => r.assignedToId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/care`;
  const now = new Date();
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("خدمة المتعاملين", "Customer care")} description={t("الأقرب استحقاقاً أولاً. بلاغات السلامة تُبلغ المالك فوراً.", "Nearest deadline first. Safety cases notify the owner immediately.")} />
      <Tabs active={sp.mine ? "mine" : status ?? "open"} items={[
        { key: "open", href: base, label: t("المفتوحة", "Open") }, { key: "mine", href: `${base}?mine=1`, label: t("المسندة إليّ", "Assigned to me") },
        ...(["RECEIVED", "IN_PROGRESS", "AWAITING_REPLY", "ESCALATED", "RESOLVED"] as const).map((k) => ({ key: k, href: `${base}?status=${k}`, label: CASE_STATUS[k][l], count: c[k] })),
      ]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Headset className="size-6" />} title={t("لا بلاغات", "No cases")} /> : (
          <Table head={[t("البلاغ", "Case"), t("النوع / الفئة", "Type / category"), t("الأولوية", "Priority"), t("المقدم", "From"), t("المسند إليه", "Assignee"), t("الاستحقاق", "Due"), t("الحالة", "Status")]}>
            {rows.map((x) => (
              <tr key={x.id}>
                <Td><Link href={`${base}/${x.id}`} className="font-medium hover:text-gold-600" dir="ltr">{x.ref}</Link><div className="text-xs">{x.subject}</div></Td>
                <Td>{CASE_KIND[x.kind as keyof typeof CASE_KIND]?.[l]}<div className="text-xs text-muted">{CASE_CATEGORY[x.category as keyof typeof CASE_CATEGORY]?.[l]}</div></Td>
                <Td><StatusBadge status={x.priority} map={CASE_PRIORITY} l={l} /></Td>
                <Td className="text-xs">{x.entity?.legalName ?? x.guestName ?? "—"}{!x.entityId && !x.createdById && <div className="text-muted">{t("زائر", "Guest")}</div>}</Td>
                <Td className="text-xs">{staff.find((s) => s.id === x.assignedToId)?.name ?? "—"}</Td>
                <Td className={x.dueAt && x.dueAt < now && x.status !== "RESOLVED" ? "text-danger" : ""}>{fmtDate(x.dueAt, l, true)}</Td>
                <Td><StatusBadge status={x.status} map={CASE_STATUS} l={l} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
