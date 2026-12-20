import Link from "next/link";
import { Radar } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { SEARCH_CASE_STATUS } from "@/lib/constants";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Search({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ closed?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.search" });
  const closed = !!(await searchParams).closed;
  const rows = await db.supplierSearchCase.findMany({ where: { status: closed ? { in: ["AVAILABLE", "UNAVAILABLE"] } : { notIn: ["AVAILABLE", "UNAVAILABLE"] } }, orderBy: { createdAt: "asc" }, include: { request: { select: { number: true } }, candidates: { select: { status: true } } } });
  const base = `/${l}/app/admin/search`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("البحث عن موردين", "Supplier search")} description={t("لا يُخاطب أي مرشح قبل اعتماد المالك.", "No candidate is contacted before the owner approves.")} />
      <Tabs active={closed ? "closed" : "open"} items={[{ key: "open", href: base, label: t("مفتوحة", "Open") }, { key: "closed", href: `${base}?closed=1`, label: t("مغلقة", "Closed") }]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Radar className="size-6" />} title={t("لا حالات بحث", "No search cases")} /> : (
          <Table head={[t("المرجع", "Ref"), t("السبب", "Reason"), t("المواصفات", "Specs"), t("المرشحون", "Candidates"), t("المتابعة", "Follow-up"), t("الحالة", "Status")]}>
            {rows.map((c) => <tr key={c.id}><Td><Link href={`${base}/${c.id}`} dir="ltr" className="font-medium hover:text-gold-600">{c.ref}</Link>{c.request && <div className="text-xs text-muted" dir="ltr">{c.request.number}</div>}</Td>
              <Td>{c.reason === "NO_SUPPLIER" ? t("لا مورد لطلب", "No supplier for a request") : t("خدمة جديدة", "New service")}</Td><Td className="max-w-sm text-sm">{c.specs.slice(0, 140)}</Td>
              <Td>{c.candidates.length}{c.candidates.some((x) => x.status === "PROPOSED") && <div className="text-xs text-warning">{t("بانتظار المالك", "Awaiting owner")}</div>}</Td><Td>{fmtDate(c.followUpAt, l)}</Td><Td><StatusBadge status={c.status} map={SEARCH_CASE_STATUS} l={l} /></Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
